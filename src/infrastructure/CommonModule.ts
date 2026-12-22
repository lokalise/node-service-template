import { SNSClient } from '@aws-sdk/client-sns'
import { SQSClient } from '@aws-sdk/client-sqs'
import { STSClient } from '@aws-sdk/client-sts'
import {
  CommonBullmqFactoryNew,
  type ModuleAwareQueueConfiguration,
  ModuleAwareQueueManager,
} from '@lokalise/background-jobs-common'
import {
  type Healthcheck,
  HealthcheckRefreshJob,
  HealthcheckResultsStore,
} from '@lokalise/healthcheck-utils'
import { type CommonLogger, type ErrorReporter, NoopErrorReporter } from '@lokalise/observability'
import { BugsnagErrorReporter } from '@lokalise/observability/bugsnag'
import { OpenTelemetryTransactionManager } from '@lokalise/observability/opentelemetry'
import {
  type AmqpAwareEventDefinition,
  AmqpConnectionManager,
  AmqpConsumerErrorResolver,
  type AmqpTopicPublisherManager,
  type CommonAmqpTopicPublisher,
} from '@message-queue-toolkit/amqp'
import { EventRegistry } from '@message-queue-toolkit/core'
import { SnsConsumerErrorResolver } from '@message-queue-toolkit/sns'
import type { Connection } from 'amqplib'
import { Lifetime, type NameAndRegistrationPair, type Resolver } from 'awilix'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { Redis } from 'ioredis'
import {
  AbstractModule,
  asPeriodicJobClass,
  asSingletonClass,
  asSingletonFunction,
  type DependencyInjectionOptions,
  type InferModuleDependencies,
  type InferPublicModuleDependencies,
  isAnyMessageQueueConsumerEnabled,
  isPeriodicJobEnabled,
  resolveJobQueuesEnabled,
} from 'opinionated-machine'
import { ToadScheduler } from 'toad-scheduler'
import type { z } from 'zod/v4'
import type { AppInstance } from '../app.ts'
import { FakeStoreApiClient } from '../integrations/FakeStoreApiClient.ts'
import { PermissionsMessages } from '../modules/users/consumers/permissionsMessageSchemas.ts'
import { type UsersModuleDependencies, userBullmqQueues } from '../modules/users/UserModule.ts'
import { type Config, getConfig, nodeEnv, SERVICE_NAME } from './config.ts'
import { FakeAmplitude } from './fakes/FakeAmplitude.ts'
import { DbHealthcheck, RedisHealthcheck } from './healthchecks/healthchecks.ts'
import { QueueMetricsCollectJob } from './jobs/QueueMetricsCollectJob.ts'
import { MessageProcessingMetricsManager } from './metrics/MessageProcessingMetricsManager.ts'
import { PublisherManagerAdapter } from './PublisherManagerAdapter.ts'

export type ExternalDependencies = {
  app?: AppInstance
  logger: CommonLogger
  amqpConnection?: Connection
  /** Whether the metrics plugins are registered on `app`; gates the jobs that feed them. */
  monitoringEnabled?: boolean
}
export type DependencyOverrides = Partial<DiConfig>
export type Dependencies = CommonDependencies & UsersModuleDependencies
type DiConfig = NameAndRegistrationPair<Dependencies>

declare module '@fastify/awilix' {
  interface Cradle extends Dependencies {}
  interface RequestCradle extends Dependencies {}
}

const amqpSupportedMessages = [
  ...Object.values(PermissionsMessages),
] as const satisfies AmqpAwareEventDefinition[]
export type AmqpSupportedMessages = typeof amqpSupportedMessages

export type MessagesPublishPayloadsType = z.infer<AmqpSupportedMessages[number]['publisherSchema']>

export type PublisherManager = AmqpTopicPublisherManager<
  CommonAmqpTopicPublisher<MessagesPublishPayloadsType>,
  AmqpSupportedMessages
>

const bullmqSupportedQueues = [
  ...userBullmqQueues,
] as const satisfies ModuleAwareQueueConfiguration[]
export type BullmqSupportedQueues = typeof bullmqSupportedQueues

export class CommonModule extends AbstractModule<unknown, ExternalDependencies> {
  resolveDependencies(
    diOptions: DependencyInjectionOptions,
    externalDependencies: ExternalDependencies,
  ) {
    return {
      jwt: asSingletonFunction(() => {
        if (!externalDependencies.app) {
          throw new Error('app with JWT set is necessary to use JWT as a dependency')
        }
        return externalDependencies.app.jwt
      }),
      logger: asSingletonFunction(() => externalDependencies.logger, { public: true }),

      appAbortController: asSingletonFunction(() => new AbortController(), { public: true }),

      scheduler: asSingletonFunction(
        () => {
          return externalDependencies.app?.scheduler ?? new ToadScheduler()
        },
        { public: true },
      ),

      awilixManager: asSingletonFunction(() => {
        if (!externalDependencies.app) {
          throw new Error(
            'app with awilixManager set is necessary to use awilixManager as a dependency',
          )
        }
        return externalDependencies.app?.awilixManager
      }),

      redis: asSingletonFunction(
        ({ config }: { config: CommonDependencies['config'] }): Redis => {
          return new Redis({ ...config.redis, maxRetriesPerRequest: null })
        },
        {
          public: true,
          dispose: (redis) => {
            return new Promise((resolve) => {
              void redis.quit((_err, result) => {
                return resolve(result)
              })
            })
          },
        },
      ),

      redisPublisher: asSingletonFunction(
        ({ config }: { config: CommonDependencies['config'] }): Redis => {
          return new Redis(config.redis)
        },
        {
          public: true,
          dispose: (redis) => {
            return new Promise((resolve) => {
              void redis.quit((_err, result) => {
                return resolve(result)
              })
            })
          },
        },
      ),

      redisConsumer: asSingletonFunction(
        ({ config }: { config: CommonDependencies['config'] }): Redis => {
          return new Redis(config.redis)
        },
        {
          public: true,
          dispose: (redis) => {
            return new Promise((resolve) => {
              void redis.quit((_err, result) => {
                return resolve(result)
              })
            })
          },
        },
      ),

      drizzle: asSingletonFunction(
        ({
          config,
        }: {
          config: CommonDependencies['config']
        }): PostgresJsDatabase & { $client: { end(): Promise<void> } } => {
          return drizzle(config.db.databaseUrl)
        },
        {
          public: true,
          dispose: (drizzle) => drizzle.$client.end(),
        },
      ),

      bullmqQueueManager: asSingletonFunction(
        ({
          config,
        }: {
          config: CommonDependencies['config']
        }): ModuleAwareQueueManager<BullmqSupportedQueues> =>
          new ModuleAwareQueueManager(
            SERVICE_NAME,
            new CommonBullmqFactoryNew(),
            bullmqSupportedQueues,
            {
              redisConfig: config.redis,
              isTest: nodeEnv.isTest,
            },
          ),
        {
          public: true,
          asyncInit: (manager) => manager.start(resolveJobQueuesEnabled(diOptions)),
          asyncDispose: 'dispose',
          asyncDisposePriority: 20,
        },
      ),

      amqpConnectionManager: asSingletonFunction(
        ({ config }: { config: CommonDependencies['config'] }): AmqpConnectionManager => {
          return new AmqpConnectionManager(config.amqp, externalDependencies.logger)
        },
        {
          public: true,
          lifetime: Lifetime.SINGLETON,
          asyncInit: 'init',
          asyncDispose: 'close',
          asyncInitPriority: 0, // Needs to happen before consumers init
          asyncDisposePriority: 1,
          enabled: isAnyMessageQueueConsumerEnabled(diOptions),
        },
      ),

      consumerErrorResolver: asSingletonFunction(
        () => {
          return new AmqpConsumerErrorResolver()
        },
        { public: true },
      ),

      sqsClient: asSingletonFunction(
        ({ config }: { config: Config }) => {
          return new SQSClient({
            region: config.aws.region,
            endpoint: config.aws.endpoint,
            credentials: config.aws.credentials,
          })
        },
        {
          public: true,
          dispose: (client) => {
            client.destroy()
          },
        },
      ),

      snsClient: asSingletonFunction(
        ({ config }: { config: Config }) => {
          return new SNSClient({
            region: config.aws.region,
            endpoint: config.aws.endpoint,
            credentials: config.aws.credentials,
          })
        },
        {
          public: true,
          dispose: (client) => {
            client.destroy()
          },
        },
      ),

      stsClient: asSingletonFunction(
        ({ config }: { config: Config }) => {
          return new STSClient({
            region: config.aws.region,
            endpoint: config.aws.endpoint,
            credentials: config.aws.credentials,
          })
        },
        {
          public: true,
          dispose: (client) => {
            client.destroy()
          },
        },
      ),

      snsConsumerErrorResolver: asSingletonFunction(
        () => {
          return new SnsConsumerErrorResolver()
        },
        { public: true },
      ),

      eventRegistry: asSingletonFunction(
        () => {
          return new EventRegistry(amqpSupportedMessages)
        },
        { public: true },
      ),

      publisherManager: asSingletonClass(PublisherManagerAdapter, { public: true }),

      config: asSingletonFunction(() => getConfig(), { public: true }),

      // vendor-specific dependencies
      transactionObservabilityManager: asSingletonFunction(
        ({ config }: { config: Config }) =>
          new OpenTelemetryTransactionManager(config.vendors.opentelemetry.isEnabled),
        { public: true },
      ),

      amplitude: asSingletonFunction(
        () => {
          return externalDependencies.app?.amplitude ?? new FakeAmplitude()
        },
        { public: true },
      ),

      errorReporter: asSingletonFunction(
        ({ config }: { config: Config }): ErrorReporter =>
          config.vendors.bugsnag.isEnabled
            ? new BugsnagErrorReporter({
                apiKey: config.vendors.bugsnag.apiKey ?? '',
                releaseStage: config.app.appEnv,
                appVersion: config.app.appVersion,
                ...(config.vendors.bugsnag.appType && { appType: config.vendors.bugsnag.appType }),
              })
            : new NoopErrorReporter(),
        { public: true },
      ),

      fakeStoreApiClient: asSingletonClass(FakeStoreApiClient, { public: true }),

      healthcheckRefreshJob: asSingletonClass(HealthcheckRefreshJobAdapter, {
        asyncInit: 'asyncRegister',
        asyncDispose: 'dispose',
        enabled: isPeriodicJobEnabled(
          diOptions.periodicJobsEnabled,
          HealthcheckRefreshJob.JOB_NAME,
        ),
      }),

      bullmqMetricsCollector: asSingletonFunction(() => {
        if (!externalDependencies.app?.bullMqMetrics) {
          throw new Error('app with bullMqMetricsPlugin registered is necessary to collect metrics')
        }
        return externalDependencies.app.bullMqMetrics
      }),

      queueMetricsCollectJob: asPeriodicJobClass(
        QueueMetricsCollectJob,
        { jobName: QueueMetricsCollectJob.JOB_NAME, diOptions },
        {
          enabled:
            !!externalDependencies.monitoringEnabled &&
            isPeriodicJobEnabled(diOptions.periodicJobsEnabled, QueueMetricsCollectJob.JOB_NAME),
        },
      ),

      dbHealthcheck: asSingletonClass(DbHealthcheck),
      redisHealthcheck: asSingletonClass(RedisHealthcheck),

      healthcheckStore: asSingletonFunction(() => {
        return new HealthcheckResultsStore({
          maxHealthcheckNumber: 10,
        })
      }),

      healthchecks: asSingletonFunction(
        ({
          redisHealthcheck,
          dbHealthcheck,
        }: {
          redisHealthcheck: CommonDependencies['redisHealthcheck']
          dbHealthcheck: CommonDependencies['dbHealthcheck']
        }): Healthcheck[] => {
          return [redisHealthcheck, dbHealthcheck]
        },
      ),

      messageProcessingMetricsManager: asSingletonFunction(
        () =>
          externalDependencies.app?.metrics
            ? new MessageProcessingMetricsManager(externalDependencies.app.metrics)
            : undefined,
        { public: true },
      ),
    } satisfies Record<string, Resolver<unknown>>
  }

  override resolveControllers() {
    return {}
  }
}

export type CommonDependencies = InferModuleDependencies<CommonModule>

declare module 'opinionated-machine' {
  interface PublicDependencies extends InferPublicModuleDependencies<CommonModule> {}
}

class HealthcheckRefreshJobAdapter extends HealthcheckRefreshJob {
  constructor(deps: CommonDependencies) {
    super(deps, deps.healthchecks)
  }
}
