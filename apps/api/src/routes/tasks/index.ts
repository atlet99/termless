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

import { createTaskSchema } from '@termless/shared'
import crypto from 'node:crypto'

import { taskPath } from '../../lib/task-queue.js'
import { runner } from '../../lib/runner.js'
import { requireRole } from '../../plugins/rbac.js'

import type { FastifyInstance } from 'fastify'

const MAX_WAITING = 20
const HISTORY = 50

export async function registerTaskRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/api/v1/tasks',
    {
      schema: { tags: ['tasks'], description: 'The latest tasks, without their results' },
      preHandler: [requireRole('DEVELOPER')],
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    },
    async (request) => {
      const userId = request.user?.id
      if (!userId) return []
      return fastify.prisma.task.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: HISTORY,
        omit: { result: true, diff: true },
      })
    },
  )

  fastify.get(
    '/api/v1/tasks/:id',
    {
      schema: { tags: ['tasks'], description: 'A task with its result and changes' },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const task = await fastify.prisma.task.findFirst({
        where: { id, userId: request.user?.id ?? '' },
      })
      return task ?? reply.code(404).send({ error: 'Task not found' })
    },
  )

  fastify.post(
    '/api/v1/tasks',
    {
      schema: { body: createTaskSchema, tags: ['tasks'], description: 'Queue a task' },
      preHandler: [requireRole('DEVELOPER')],
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })
      const { follows, ...body } = createTaskSchema.parse(request.body)
      const waiting = await fastify.prisma.task.count({
        where: { userId: user.id, status: { in: ['queued', 'running'] } },
      })
      if (waiting >= MAX_WAITING) return reply.code(429).send({ error: 'The queue is full' })
      const earlier = follows
        ? await fastify.prisma.task.findFirst({
            where: { id: follows, userId: user.id, status: { in: ['done', 'failed'] } },
          })
        : null
      if (follows && !earlier?.conversation) {
        return reply.code(400).send({ error: 'This task has no conversation to continue' })
      }
      // A conversation belongs to its agent and folder; Claude Code takes the id we choose
      const conversation = earlier
        ? {
            tool: earlier.tool,
            directory: earlier.directory,
            conversation: earlier.conversation,
            resumes: true,
          }
        : { conversation: body.tool === 'CLAUDE' ? crypto.randomUUID() : null }
      const task = await fastify.prisma.task.create({
        data: { ...body, ...conversation, userId: user.id },
      })
      void fastify.audit(user.id, 'task.create', { tool: body.tool, mode: body.mode }, request.ip)
      return reply.code(201).send(task)
    },
  )

  fastify.delete(
    '/api/v1/tasks/:id',
    {
      schema: { tags: ['tasks'], description: 'Stop a task if it runs and forget it' },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request, reply) => {
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })
      const { id } = request.params as { id: string }
      const task = await fastify.prisma.task.findFirst({ where: { id, userId: user.id } })
      if (!task) return reply.code(404).send({ error: 'Task not found' })
      // The agent must be gone before its record is: nothing may run unseen
      if (task.status === 'running') await runner('DELETE', taskPath(task))
      await fastify.prisma.task.delete({ where: { id } })
      void fastify.audit(user.id, 'task.delete', { taskId: id }, request.ip)
      return { ok: true }
    },
  )
}
