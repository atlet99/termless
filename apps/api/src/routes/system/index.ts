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

import { statfs } from 'node:fs/promises'
import type { FastifyInstance } from 'fastify'
import { runner } from '../../lib/runner.js'
import { requireRole } from '../../plugins/rbac.js'

const startTime = Date.now()

export async function registerSystemRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/health',
    {
      schema: { tags: ['system'], description: 'Liveness probe' },
    },
    async () => {
      return {
        status: 'ok',
        uptime: Math.floor((Date.now() - startTime) / 1000),
        version: process.env.npm_package_version ?? '0.1.0',
        timestamp: new Date().toISOString(),
      }
    },
  )

  fastify.get(
    '/api/v1/me/stats',
    {
      schema: { tags: ['system'], description: 'Resource usage of the own terminal container' },
    },
    async (request, reply) => {
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })
      return runner('GET', `/users/${user.id}/stats`)
    },
  )

  fastify.get(
    '/api/v1/me/environment',
    {
      schema: { tags: ['system'], description: 'Whether a newer terminal image waits' },
    },
    async (request, reply) => {
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })
      return runner<{ outdated: boolean }>('GET', `/users/${user.id}/environment`).catch(() => ({
        outdated: false,
      }))
    },
  )

  fastify.post(
    '/api/v1/me/environment/restart',
    {
      schema: {
        tags: ['system'],
        description: 'Replace the own terminal container; the home directory stays',
      },
      preHandler: [requireRole('DEVELOPER')],
      config: { rateLimit: { max: 5, timeWindow: '10 minutes' } },
    },
    async (request, reply) => {
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })
      const running = await fastify.prisma.task.count({
        where: { userId: user.id, status: 'running' },
      })
      if (running > 0) {
        return reply.code(409).send({ error: 'A task is running: wait for it or stop it first' })
      }
      await runner('DELETE', `/users/${user.id}/container`)
      void fastify.audit(user.id, 'environment.restart', {}, request.ip)
      return { ok: true }
    },
  )

  fastify.get(
    '/ready',
    {
      schema: { tags: ['system'], description: 'Readiness probe' },
    },
    // eslint-disable-next-line sonarjs/cognitive-complexity -- a flat list of independent probes
    async (_request, reply) => {
      const checks: Record<string, { status: string; latencyMs?: number; freeGb?: number }> = {}
      let overallStatus: 'ok' | 'degraded' | 'down' = 'ok'

      const dbStart = Date.now()
      try {
        await fastify.prisma.$queryRaw`SELECT 1`
        checks.database = { status: 'ok', latencyMs: Date.now() - dbStart }
      } catch {
        checks.database = { status: 'down', latencyMs: Date.now() - dbStart }
        overallStatus = 'down'
      }

      const redisUrl = process.env.REDIS_URL
      if (redisUrl) {
        const redisStart = Date.now()
        try {
          const { getRedisClient } = await import('@termless/auth')
          const client = await getRedisClient(redisUrl)
          await client.ping()
          checks.redis = { status: 'ok', latencyMs: Date.now() - redisStart }
        } catch {
          checks.redis = { status: 'down', latencyMs: Date.now() - redisStart }
          overallStatus = overallStatus === 'down' ? 'down' : 'degraded'
        }
      }

      try {
        await runner('GET', '/health')
        checks.runner = { status: 'ok' }
      } catch {
        checks.runner = { status: 'down' }
        overallStatus = overallStatus === 'down' ? 'down' : 'degraded'
      }

      try {
        const { bavail, bsize } = await statfs(process.env.RECORDINGS_DIR ?? '/tmp')
        const freeGb = Math.floor((bavail * bsize) / 1024 ** 3)
        checks.disk = { status: freeGb > 1 ? 'ok' : 'degraded', freeGb }
        if (freeGb <= 1) overallStatus = overallStatus === 'down' ? 'down' : 'degraded'
      } catch {
        checks.disk = { status: 'unknown' }
      }

      const statusCode = overallStatus === 'down' ? 503 : 200
      return reply.code(statusCode).send({
        status: overallStatus,
        checks,
        timestamp: new Date().toISOString(),
      })
    },
  )
}
