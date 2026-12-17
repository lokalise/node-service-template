import { randomUUID } from 'node:crypto'

import type { RequestContext } from '@lokalise/fastify-extras'
import { globalLogger } from '@lokalise/observability'

export function createRequestContext(): RequestContext {
  return {
    reqId: randomUUID(),
    logger: globalLogger,
  }
}
