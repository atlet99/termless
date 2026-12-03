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

import { toolVersionSchema } from '@termless/shared'

import { runner } from '../../lib/runner.js'
import { requireRole } from '../../plugins/rbac.js'

import type { FastifyInstance } from 'fastify'

const INSTALL_TIMEOUT_MS = 11 * 60 * 1000

interface Installed {
  tools: { tool: 'claude' | 'opencode'; installed: string; versions: string[] }[]
}

const column = (tool: 'claude' | 'opencode') =>
  tool === 'claude' ? 'claudeVersion' : 'opencodeVersion'

/** Which release of Claude Code and opencode the own terminals run. */
export async function registerToolRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/api/v1/me/tools',
    {
      schema: { tags: ['tools'], description: 'Installed and available tool versions' },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request, reply) => {
      const userId = request.user?.id
      if (!userId) return reply.code(401).send({ error: 'Unauthorized' })
      const chosen = await fastify.prisma.userPreference.findUnique({ where: { userId } })
      const found = await runner<Installed>('GET', `/users/${userId}/tools`)
      return {
        tools: found.tools.map((entry) => ({
          ...entry,
          chosen: chosen?.[column(entry.tool)] ?? 'image',
        })),
      }
    },
  )

  fastify.put(
    '/api/v1/me/tools',
    {
      schema: { body: toolVersionSchema, tags: ['tools'], description: 'Choose a tool version' },
      preHandler: [requireRole('DEVELOPER')],
      config: { rateLimit: { max: 10, timeWindow: '10 minutes' } },
    },
    async (request, reply) => {
      const userId = request.user?.id
      if (!userId) return reply.code(401).send({ error: 'Unauthorized' })
      const body = toolVersionSchema.parse(request.body)
      // Applied first, recorded after: the preference never names a version that does not run
      const applied = await runner<{ version: string }>(
        'PUT',
        `/users/${userId}/tools`,
        body,
        INSTALL_TIMEOUT_MS,
      )
      const data = { [column(body.tool)]: applied.version }
      await fastify.prisma.userPreference.upsert({
        where: { userId },
        update: data,
        create: { userId, ...data },
      })
      void fastify.audit(userId, 'tools.version', { tool: body.tool, ...applied }, request.ip)
      return applied
    },
  )
}
