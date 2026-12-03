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

import { createSessionSchema, execCommandSchema, patchSessionSchema } from '@termless/shared'
import { activeSessionsTotal, isHomeDirectory, sessionOrderSchema } from '@termless/shared'
import crypto from 'node:crypto'
import type { Session } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { eventBus } from '../../lib/event-bus.js'
import { ensureTerminal, runner, sessionPath } from '../../lib/runner.js'
import { requireRole } from '../../plugins/rbac.js'
import { triggerWebhook } from '../webhooks/index.js'

/** The template's start-up commands, in the order they were chosen. */
async function runSnippets(fastify: FastifyInstance, session: Session, ids: string[]) {
  if (ids.length === 0) return
  const snippets = await fastify.prisma.snippet.findMany({
    where: { id: { in: ids }, userId: session.userId },
  })
  try {
    for (const id of ids) {
      const command = snippets.find((snippet) => snippet.id === id)?.command
      if (command) await runner('POST', `${sessionPath(session)}/command`, { command })
    }
  } catch (error) {
    // The terminal already works: a failed start-up command must not remove it
    fastify.log.error({ error, sessionId: session.id }, 'Template command failed')
  }
}

export async function registerSessionRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/api/v1/sessions',
    {
      schema: { tags: ['sessions'], description: 'List user sessions' },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request) => {
      const prisma = fastify.prisma
      const userId = request.user?.id
      if (!userId) return []
      const sessions = await prisma.session.findMany({
        where: { userId },
        orderBy: [{ position: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      })
      return sessions
    },
  )

  fastify.get(
    '/api/v1/sessions/activity',
    {
      schema: { tags: ['sessions'], description: 'What the agents in the terminals are doing' },
      preHandler: [requireRole('DEVELOPER')],
      // Polled by every open page
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    },
    async (request) => {
      const userId = request.user?.id
      if (!userId) return []
      // A status is a convenience: without the runner there is simply none
      const activity = await runner<{ name: string; state: string; since: number }[]>(
        'GET',
        `/users/${userId}/activity`,
        undefined,
        10_000,
      ).catch(() => [])
      if (activity.length === 0) return []
      const sessions = await fastify.prisma.session.findMany({
        where: { userId },
        select: { id: true, tmuxSession: true },
      })
      return activity.flatMap(({ name, state, since }) => {
        const session = sessions.find((s) => s.tmuxSession === name)
        return session ? [{ id: session.id, state, since }] : []
      })
    },
  )

  fastify.put(
    '/api/v1/sessions/order',
    {
      schema: { body: sessionOrderSchema, tags: ['sessions'], description: 'Arrange tabs' },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request, reply) => {
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })
      const { ids } = sessionOrderSchema.parse(request.body)
      const prisma = fastify.prisma
      // All or nothing; the owner filter makes foreign ids change nothing
      await prisma.$transaction(
        ids.map((id, position) =>
          prisma.session.updateMany({ where: { id, userId: user.id }, data: { position } }),
        ),
      )
      return { ok: true }
    },
  )

  fastify.post(
    '/api/v1/sessions',
    {
      schema: {
        body: createSessionSchema,
        tags: ['sessions'],
        description: 'Create terminal session',
      },
      preHandler: [requireRole('DEVELOPER')],
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = createSessionSchema.parse(request.body)
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })
      const prisma = fastify.prisma

      const template = body.templateId
        ? await prisma.sessionTemplate.findFirst({
            where: { id: body.templateId, userId: user.id },
          })
        : null
      if (body.templateId && !template) {
        return reply.code(404).send({ error: 'Template not found' })
      }
      if (template && !isHomeDirectory(template.workingDir)) {
        return reply.code(400).send({
          error: 'Edit the template: its directory must be relative to the home directory',
        })
      }
      const tool = template?.tool ?? body.tool

      const workspace = body.workspaceId
        ? await prisma.workspace.findFirst({ where: { id: body.workspaceId, userId: user.id } })
        : null

      const maxSessions = Number(process.env.MAX_SESSIONS_PER_USER) || 5
      // Parallel requests would all pass a plain count: serialize them per user
      const session = await prisma.$transaction(async (transaction) => {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user.id}))`
        const count = await transaction.session.count({ where: { userId: user.id } })
        if (count >= maxSessions) return null
        return transaction.session.create({
          data: {
            userId: user.id,
            name: body.name ?? template?.name ?? null,
            notes: body.notes ?? null,
            tool,
            tmuxSession: `termless-${crypto.randomUUID()}`,
            workspace: workspace?.name ?? (body.directory || template?.workingDir || null),
            envVars: template?.envVars ?? null,
            lastSeenAt: new Date(),
          },
        })
      })
      if (!session) return reply.code(429).send({ error: 'Session limit reached' })

      try {
        await ensureTerminal(fastify, session)
      } catch (error) {
        await prisma.session.delete({ where: { id: session.id } })
        throw error
      }
      if (template) await runSnippets(fastify, session, template.snippetIds)

      activeSessionsTotal.inc({ tool, role: user.role })
      void fastify.audit(user.id, 'session.create', { tool }, request.ip)
      void triggerWebhook(fastify, 'session.created', { sessionId: session.id }, user.id)
      eventBus.publish(user.id, {
        type: 'session.created',
        timestamp: new Date().toISOString(),
        data: { sessionId: session.id, tool },
      })

      return {
        id: session.id,
        tool: session.tool,
        tmuxSession: session.tmuxSession,
        wsUrl: `/ws/terminal/${session.id}`,
      }
    },
  )

  fastify.delete(
    '/api/v1/sessions/:id',
    {
      schema: { tags: ['sessions'], description: 'Delete session' },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })
      const prisma = fastify.prisma

      const session = await prisma.session.findUnique({ where: { id } })
      if (!session) {
        return reply.code(404).send({ error: 'Session not found' })
      }
      if (session.userId !== user.id && user.role !== 'ADMIN') {
        return reply.code(403).send({ error: 'Forbidden' })
      }

      await runner('DELETE', sessionPath(session))
      await prisma.session.delete({ where: { id } })

      activeSessionsTotal.dec({ tool: session.tool, role: user.role })
      void fastify.audit(user.id, 'session.delete', { sessionId: id }, request.ip)
      void triggerWebhook(fastify, 'session.terminated', { sessionId: id }, user.id)
      eventBus.publish(user.id, {
        type: 'session.terminated',
        timestamp: new Date().toISOString(),
        data: { sessionId: id },
      })

      return { ok: true }
    },
  )

  fastify.post(
    '/api/v1/sessions/:id/exec',
    {
      schema: {
        body: execCommandSchema,
        tags: ['sessions'],
        description: 'Execute command in terminal session',
      },
      preHandler: [requireRole('DEVELOPER')],
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const body = execCommandSchema.parse(request.body)

      const prisma = fastify.prisma
      const session = await prisma.session.findUnique({ where: { id } })
      if (!session) return reply.code(404).send({ error: 'Session not found' })
      if (session.userId !== user.id) {
        return reply.code(403).send({ error: 'Forbidden' })
      }

      await ensureTerminal(fastify, session)
      await runner('POST', `${sessionPath(session)}/command`, { command: body.command })

      void fastify.audit(
        user.id,
        'session.exec',
        { sessionId: id, command: body.command },
        request.ip,
      )

      return { ok: true }
    },
  )

  fastify.patch(
    '/api/v1/sessions/:id',
    {
      schema: {
        body: patchSessionSchema,
        tags: ['sessions'],
        description: 'Update session name, notes or tab colour',
      },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const body = patchSessionSchema.parse(request.body)
      const prisma = fastify.prisma

      const session = await prisma.session.findUnique({ where: { id } })
      if (!session) return reply.code(404).send({ error: 'Session not found' })
      if (session.userId !== user.id && user.role !== 'ADMIN') {
        return reply.code(403).send({ error: 'Forbidden' })
      }

      const data: Record<string, unknown> = {}
      if (body.name !== undefined) data.name = body.name
      if (body.notes !== undefined) data.notes = body.notes
      if (body.color !== undefined) data.color = body.color

      const updated = await prisma.session.update({ where: { id }, data })
      return updated
    },
  )
}
