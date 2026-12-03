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

import { cloneWorkspaceSchema, createWorkspaceSchema } from '@termless/shared'
import type { FastifyInstance } from 'fastify'
import { eventBus } from '../../lib/event-bus.js'
import { runner } from '../../lib/runner.js'
import { requireRole } from '../../plugins/rbac.js'
import { triggerWebhook } from '../webhooks/index.js'

const WORKSPACE_HOME = '/home/node'

const workspacePath = (userId: string, name: string) => `/users/${userId}/workspaces/${name}`

async function addWorkspace(
  fastify: FastifyInstance,
  userId: string,
  name: string,
  cloneUrl?: string,
) {
  await runner('PUT', workspacePath(userId, name), cloneUrl ? { cloneUrl } : {})
  const workspace = await fastify.prisma.workspace.create({
    data: { userId, name, path: `${WORKSPACE_HOME}/${name}` },
  })
  void triggerWebhook(fastify, 'workspace.created', { workspaceId: workspace.id }, userId)
  eventBus.publish(userId, {
    type: 'workspace.created',
    timestamp: new Date().toISOString(),
    data: { workspaceId: workspace.id, name },
  })
  return workspace
}

export async function registerWorkspaceRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/api/v1/workspaces',
    {
      schema: { tags: ['workspaces'], description: 'List workspaces' },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request) => {
      const prisma = fastify.prisma
      const userId = request.user?.id
      if (!userId) return []
      const workspaces = await prisma.workspace.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      })
      return workspaces
    },
  )

  fastify.get(
    '/api/v1/folders',
    {
      schema: { tags: ['workspaces'], description: 'Directories a terminal can start in' },
      preHandler: [requireRole('DEVELOPER')],
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request) => {
      const userId = request.user?.id
      return userId ? runner<string[]>('GET', `/users/${userId}/folders`) : []
    },
  )

  fastify.get(
    '/api/v1/workspaces/:id/git-status',
    {
      schema: { tags: ['workspaces'], description: 'Get git status for workspace' },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const workspace = await fastify.prisma.workspace.findFirst({ where: { id, userId: user.id } })
      if (!workspace) return reply.code(404).send({ error: 'Workspace not found' })

      return runner<{ branch: string; changedFiles: number }>(
        'GET',
        `${workspacePath(user.id, workspace.name)}/git-status`,
      )
    },
  )

  fastify.get(
    '/api/v1/workspaces/:id/files',
    {
      schema: {
        tags: ['workspaces'],
        description: 'Get file tree for workspace (shallow, 2 levels)',
      },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const workspace = await fastify.prisma.workspace.findFirst({ where: { id, userId: user.id } })
      if (!workspace) return reply.code(404).send({ error: 'Workspace not found' })

      return runner<{ entries: unknown[] }>(
        'GET',
        `${workspacePath(user.id, workspace.name)}/files`,
      )
    },
  )

  fastify.post(
    '/api/v1/workspaces',
    {
      schema: {
        body: createWorkspaceSchema,
        tags: ['workspaces'],
        description: 'Create workspace',
      },
      preHandler: [requireRole('DEVELOPER')],
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const { name } = createWorkspaceSchema.parse(request.body)
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const workspace = await addWorkspace(fastify, user.id, name)
      void fastify.audit(user.id, 'workspace.create', { name }, request.ip)
      return reply.code(201).send(workspace)
    },
  )

  fastify.post(
    '/api/v1/workspaces/clone',
    {
      schema: {
        body: cloneWorkspaceSchema,
        tags: ['workspaces'],
        description: 'Clone git repository as workspace',
      },
      preHandler: [requireRole('DEVELOPER')],
      config: { rateLimit: { max: 5, timeWindow: '10 minutes' } },
    },
    async (request, reply) => {
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const { url, name } = cloneWorkspaceSchema.parse(request.body)
      const workspace = await addWorkspace(fastify, user.id, name, url)
      void fastify.audit(user.id, 'workspace.clone', { url, name }, request.ip)
      return reply.code(201).send(workspace)
    },
  )

  fastify.delete(
    '/api/v1/workspaces/:id',
    {
      schema: { tags: ['workspaces'], description: 'Delete workspace' },
      preHandler: [requireRole('DEVELOPER')],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const user = request.user
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })
      const prisma = fastify.prisma

      const workspace = await prisma.workspace.findFirst({ where: { id, userId: user.id } })
      if (!workspace) return reply.code(404).send({ error: 'Workspace not found' })

      await prisma.workspace.delete({ where: { id } })
      void fastify.audit(user.id, 'workspace.delete', { workspaceId: id }, request.ip)
      void triggerWebhook(fastify, 'workspace.deleted', { workspaceId: id }, user.id)
      eventBus.publish(user.id, {
        type: 'workspace.deleted',
        timestamp: new Date().toISOString(),
        data: { workspaceId: id },
      })

      return { ok: true }
    },
  )
}
