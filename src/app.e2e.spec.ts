import { randomUUID } from 'node:crypto'
import { buildPool, sendGet, TEST_OPTIONS } from '@lokalise/backend-http-client'
import { HealthcheckRefreshJob } from '@lokalise/healthcheck-utils'
import { validate } from '@readme/openapi-parser'
import { cleanRedis } from '../test/RedisCleaner.ts'
import type { AppInstance } from './app.ts'
import { getApp } from './app.ts'
import { type Config, SERVICE_NAME } from './infrastructure/config.ts'
import { QueueMetricsCollectJob } from './infrastructure/jobs/QueueMetricsCollectJob.ts'
import { UserImportJob } from './modules/users/job-queue-processors/UserImportJob.ts'

describe('app', () => {
  let app: AppInstance
  beforeAll(async () => {
    app = await getApp({
      monitoringEnabled: true,
      healthchecksEnabled: true,
      periodicJobsEnabled: [HealthcheckRefreshJob.JOB_NAME, QueueMetricsCollectJob.JOB_NAME],
      jobQueuesEnabled: [UserImportJob.QUEUE_ID],
      app: {
        metrics: {
          isEnabled: true,
        },
      },
    })
  })

  afterAll(async () => {
    // QueueMetricsCollectJob keeps its single-consumer lock for a while after a successful run and
    // closing the app doesn't release it, so a quick rerun of this file would skip collection.
    await cleanRedis(app.diContainer.cradle.redis)
    await app.close()
  })

  describe('healthcheck', () => {
    it('Returns public health check information', async () => {
      const response = await app.inject().get('/').end()

      expect(response.json()).toMatchObject({
        gitCommitSha: 'sha',
        heartbeat: 'HEALTHY',
        version: '1',
      })
      expect(response.statusCode).toBe(200)
    })

    it('Returns shallow liveness probe', async () => {
      const response = await app.inject().get('/live').end()

      expect(response.json()).toEqual({ status: 'OK' })
      expect(response.statusCode).toBe(200)
    })

    it('Returns private health check information', async () => {
      const response = await app.inject().get('/health').end()

      expect(response.json()).toMatchObject({
        gitCommitSha: 'sha',
        heartbeat: 'HEALTHY',
        checks: {
          postgres: 'HEALTHY',
          redis: 'HEALTHY',
        },
        version: '1',
      })
      expect(response.statusCode).toBe(200)
    })
  })

  describe('metrics', () => {
    it('Returns Prometheus metrics', async () => {
      const response = await sendGet(
        buildPool('http://127.0.0.1:9080', { connections: 1 }),
        '/metrics',
        TEST_OPTIONS,
      )

      expect(response.result.statusCode).toBe(200)
    })

    it('Returns BullMQ queue metrics after collection', async () => {
      await app.diContainer.cradle.queueMetricsCollectJob.process(randomUUID())
      const response = await sendGet(
        buildPool('http://127.0.0.1:9080', { connections: 1 }),
        '/metrics',
        TEST_OPTIONS,
      )

      expect(response.result.statusCode).toBe(200)
      expect(response.result.body).toContain(
        `bullmq_jobs_count{status="waiting",queue="${SERVICE_NAME}.user.${UserImportJob.QUEUE_ID}"} 0`,
      )
    })

    it('Returns Prometheus healthcheck metrics', async () => {
      await app.diContainer.cradle.healthcheckRefreshJob.process(randomUUID())
      const response = await sendGet(
        buildPool('http://127.0.0.1:9080', { connections: 1 }),
        '/metrics',
        TEST_OPTIONS,
      )

      expect(response.result.statusCode).toBe(200)
      expect(response.result.body).toContain('redis_availability 1')
      expect(response.result.body).toContain('redis_latency_msecs ')

      expect(response.result.body).toContain('postgres_availability 1')
      expect(response.result.body).toContain('postgres_latency_msecs ')
    })
  })

  describe('OpenAPI documentation', () => {
    it('Returns OpenAPI information (Redirect)', async () => {
      const response = await app.inject().get('/documentation').end()

      expect(response.statusCode).toBe(301)
    })

    it('Returns OpenAPI information (HTML)', async () => {
      const response = await app.inject().get('/documentation/').end()

      expect(response.statusCode).toBe(200)
    })

    it('Returns OpenAPI information (OpenAPI.json)', async () => {
      const response = await app.inject().get('/documentation/openapi.json').end()

      expect(response.statusCode).toBe(200)

      const openApiSpec = response.json()
      const validationResult = await validate(openApiSpec)

      expect(validationResult).toMatchObject({
        valid: true,
      })
    })

    it('Serves docs with a CSP that allows the Scalar inline bootstrap script', async () => {
      const response = await app.inject().get('/documentation/').end()

      const csp = response.headers['content-security-policy']
      expect(csp).toBeDefined()
      expect(csp).toContain("script-src 'self' 'unsafe-inline'")
    })

    it('Does not leak the relaxed docs CSP to non-documentation routes', async () => {
      const response = await app.inject().get('/').end()

      const csp = response.headers['content-security-policy']
      expect(csp ?? '').not.toContain("script-src 'self' 'unsafe-inline'")
    })
  })

  describe('config overrides in tests', () => {
    describe('when not overwritten', () => {
      let config: Config
      let app: AppInstance
      beforeEach(async () => {
        app = await getApp()
        config = app.diContainer.cradle.config
      })

      afterEach(async () => {
        await app.close()
      })

      it('resolves to default value', () => {
        expect(config.vendors.amplitude.isEnabled).toBe(false)
        expect(config.vendors.amplitude.serverZone).toBe('EU')
        expect(config.vendors.amplitude.flushIntervalMillis).toBe(10000)
      })
    })

    describe('when overwritten', () => {
      let config: Config
      let app: AppInstance
      beforeEach(async () => {
        app = await getApp({ vendors: { amplitude: { serverZone: 'US' } } })
        config = app.diContainer.cradle.config
      })
      afterEach(async () => {
        await app.close()
      })

      it('resolves to override value', () => {
        expect(config.vendors.amplitude.isEnabled).toBe(false)
        expect(config.vendors.amplitude.serverZone).toBe('US')
        expect(config.vendors.amplitude.flushIntervalMillis).toBe(10000)
      })
    })
  })
})
