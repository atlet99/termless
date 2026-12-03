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

import { eventBus } from './event-bus.js'
import { runner, sessionPath } from './runner.js'

import type { FastifyInstance } from 'fastify'

const HOUR_MS = 60 * 60 * 1000
const CHECK_MS = 10 * 60 * 1000
const DEFAULT_IDLE_HOURS = 24

/**
 * A terminal lives while somebody uses it: an open connection keeps `lastSeenAt` fresh
 * (ws/terminal.ts). Left alone for TERMINAL_IDLE_HOURS it is closed; 0 keeps it forever.
 */
export async function expireIdleSessions(fastify: FastifyInstance, now = Date.now()) {
  const hours = Number(process.env.TERMINAL_IDLE_HOURS ?? DEFAULT_IDLE_HOURS)
  if (Number.isNaN(hours) || hours <= 0) return
  const cutoff = new Date(now - hours * HOUR_MS)
  const idle = await fastify.prisma.session.findMany({
    where: {
      OR: [{ lastSeenAt: { lt: cutoff } }, { lastSeenAt: null, createdAt: { lt: cutoff } }],
    },
  })
  for (const session of idle) {
    try {
      await runner('DELETE', sessionPath(session))
      await fastify.prisma.session.delete({ where: { id: session.id } })
    } catch (error) {
      // The runner may be restarting: the next round tries again
      fastify.log.warn({ error, sessionId: session.id }, 'Failed to close an idle terminal')
      continue
    }
    void fastify.audit(session.userId, 'session.expire', { sessionId: session.id })
    eventBus.publish(session.userId, {
      type: 'session.terminated',
      timestamp: new Date(now).toISOString(),
      data: { sessionId: session.id, reason: 'idle' },
    })
  }
}

export function scheduleSessionExpiry(fastify: FastifyInstance): void {
  const timer = setInterval(() => {
    expireIdleSessions(fastify).catch((error: unknown) => {
      fastify.log.error({ error }, 'Idle terminal check failed')
    })
  }, CHECK_MS)
  fastify.addHook('onClose', () => {
    clearInterval(timer)
  })
}
