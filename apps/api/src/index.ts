/**
 * Copyright 2026 Abdurakhman Rakhmankulov
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 * http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import './instrumentation.js'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'
import { trace } from '@opentelemetry/api'
import { buildApp } from './app.js'

const PORT = Number(process.env.PORT) || 3000
const HOST = process.env.HOST ?? '0.0.0.0'

async function main() {
  const loggerConfig: Record<string, unknown> = {
    level: process.env.LOG_LEVEL ?? 'info',
    formatters: {
      log(object: Record<string, unknown>) {
        const span = trace.getActiveSpan()
        if (!span) return object
        const ctx = span.spanContext()
        return {
          ...object,
          traceId: ctx.traceId,
          spanId: ctx.spanId,
        }
      },
    },
    ...(process.env.NODE_ENV === 'development'
      ? {
          transport: {
            target: 'pino-pretty',
            options: { translateTime: 'HH:MM:ss Z', ignore: 'pid,hostname' },
          },
        }
      : {}),
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  })
  const fastify = await buildApp(prisma, loggerConfig)

  fastify.addHook('onClose', async () => {
    await prisma.$disconnect()
  })

  try {
    await fastify.listen({ port: PORT, host: HOST })
    fastify.log.info(`Termless API listening on ${HOST}:${PORT}`)
  } catch (err) {
    fastify.log.error(err)
    process.exit(1)
  }
}

main().catch((err: unknown) => {
  console.error('Fatal startup error:', err)
  process.exit(1)
})
