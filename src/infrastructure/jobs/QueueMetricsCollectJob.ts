import { AbstractPeriodicJob, type JobExecutionContext } from '@lokalise/background-jobs-common'

import type { CommonDependencies } from '../CommonModule.ts'

export type BullmqMetricsCollector = { collect: () => Promise<void> }

/**
 * Drives the BullMQ metrics collection (the plugin runs in `manual` mode). Running it as a
 * single-consumer periodic job means only one instance queries the queues per interval.
 */
export class QueueMetricsCollectJob extends AbstractPeriodicJob {
  static readonly JOB_NAME = 'QueueMetricsCollectJob'

  private readonly collector: BullmqMetricsCollector

  constructor(dependencies: CommonDependencies) {
    super(
      {
        jobId: QueueMetricsCollectJob.JOB_NAME,
        schedule: {
          intervalInMs: 5000,
        },
        singleConsumerMode: {
          enabled: true,
        },
      },
      {
        redis: dependencies.redis,
        errorReporter: dependencies.errorReporter,
        logger: dependencies.logger,
        scheduler: dependencies.scheduler,
        transactionObservabilityManager: dependencies.transactionObservabilityManager,
      },
    )
    this.collector = dependencies.bullmqMetricsCollector
  }

  protected async processInternal(_context: JobExecutionContext): Promise<void> {
    await this.collector.collect()
  }
}
