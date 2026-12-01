import { OpenTelemetryTransactionManager } from '@lokalise/fastify-extras'
import { globalLogger } from '@lokalise/node-core'
import type { AwilixContainer } from 'awilix'
import { AwilixManager } from 'awilix-manager'
import { AbstractTestContextFactory, type DIContext } from 'opinionated-machine'
import type { AppInstance } from '../src/app.ts'
import type { Dependencies, ExternalDependencies } from '../src/infrastructure/CommonModule.ts'
import type { Config } from '../src/infrastructure/config.ts'
import { getConfig } from '../src/infrastructure/config.ts'
import { ALL_MODULES } from '../src/modules.ts'

export type TestContext = DIContext<Dependencies, Config, ExternalDependencies>

class TestContextFactory extends AbstractTestContextFactory<
  Dependencies,
  ExternalDependencies,
  Config
> {
  constructor() {
    super({ logger: globalLogger }, ALL_MODULES)
  }

  // The AwilixManager is bound to the container, and each test context gets a new container.
  protected override resolveExternalDependencies(
    diContainer: AwilixContainer<Dependencies>,
  ): ExternalDependencies {
    const fakeApp: Partial<AppInstance> = {
      openTelemetryTransactionManager: OpenTelemetryTransactionManager.createDisabled(),
      awilixManager: new AwilixManager({
        diContainer,
        asyncDispose: true,
        asyncInit: true,
        eagerInject: true,
      }),
    }

    return {
      app: fakeApp as AppInstance,
      logger: globalLogger,
    }
  }

  resolveBaseAppConfig() {
    return getConfig()
  }
}

export const testContextFactory = new TestContextFactory()
