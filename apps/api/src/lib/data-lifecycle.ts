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

/* How long data lives: see docs/data-retention.md */
import { revokeUserSessions } from '@termless/auth'
import { unlink } from 'node:fs/promises'

import { runner } from './runner.js'

import type { FastifyInstance } from 'fastify'

const DAY_MS = 24 * 60 * 60 * 1000

async function removeFiles(fastify: FastifyInstance, paths: string[]): Promise<void> {
  for (const path of paths) {
    await unlink(path).catch((error: unknown) => {
      // Already gone is fine; anything else must be visible to the operator
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        fastify.log.error({ error, path }, 'Failed to delete a recording file')
      }
    })
  }
}

/**
 * Erases a user. Access is cut first; containers and volumes go before the database rows, so that a
 * failure leaves the account in place and the deletion can simply be repeated.
 */
export async function eraseUser(fastify: FastifyInstance, userId: string): Promise<boolean> {
  const { prisma } = fastify
  if (!(await prisma.user.findUnique({ where: { id: userId } }))) return false
  await prisma.apiToken.deleteMany({ where: { userId } })
  if (process.env.REDIS_URL) await revokeUserSessions(process.env.REDIS_URL, userId)
  await runner('DELETE', `/users/${userId}/data`)
  const recordings = await prisma.recording.findMany({ where: { userId } })
  await removeFiles(
    fastify,
    recordings.map((recording) => recording.filePath),
  )
  // Cascades to sessions, recordings, variables, templates, webhooks and the user's audit entries
  await prisma.user.delete({ where: { id: userId } })
  return true
}

const days = (name: string) => Math.max(0, Number(process.env[name]) || 0)

/** Deletes recordings and audit entries older than the configured number of days. */
export async function applyRetention(fastify: FastifyInstance, now = Date.now()): Promise<void> {
  const recordingDays = days('RECORDING_RETENTION_DAYS')
  if (recordingDays > 0) {
    const where = { createdAt: { lt: new Date(now - recordingDays * DAY_MS) } }
    const expired = await fastify.prisma.recording.findMany({ where })
    await removeFiles(
      fastify,
      expired.map((recording) => recording.filePath),
    )
    await fastify.prisma.recording.deleteMany({ where })
  }
  const auditDays = days('AUDIT_RETENTION_DAYS')
  if (auditDays > 0) {
    await fastify.prisma.auditLog.deleteMany({
      where: { createdAt: { lt: new Date(now - auditDays * DAY_MS) } },
    })
  }
}

/** Runs the retention rules now and then once a day. */
export function scheduleRetention(fastify: FastifyInstance): void {
  const run = () => {
    applyRetention(fastify).catch((error: unknown) => {
      fastify.log.error({ error }, 'Retention run failed')
    })
  }
  run()
  const timer = setInterval(run, DAY_MS)
  fastify.addHook('onClose', async () => {
    clearInterval(timer)
  })
}
