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

import websocket from '@fastify/websocket'
import Fastify from 'fastify'
import crypto from 'node:crypto'
import { z, ZodError } from 'zod'

import { attach } from './attach.js'
import {
  agentActivity,
  containerStats,
  environmentStatus,
  createWorkspace,
  ensureSession,
  gitStatus,
  killSession,
  removeTask,
  startTask,
  taskReport,
  listFolders,
  listFiles,
  removeContainer,
  removeUserData,
  RunnerError,
  sendCommand,
} from './docker.js'
import { applyTool, listTools } from './tools.js'

import type { FastifyServerOptions } from 'fastify'

const userId = z.string().regex(/^[\da-z]{1,64}$/i)
const sessionName = z.string().regex(/^[\w-]{1,100}$/)
const workspaceName = z.string().regex(/^[\w-]{1,100}$/)
const sessionParameters = z.object({ userId, name: sessionName })
const workspaceParameters = z.object({ userId, workspace: workspaceName })

const sessionBody = z.object({
  tool: z.enum(['BASH', 'CLAUDE', 'OPENCODE']),
  env: z.record(z.string().regex(/^[A-Z_a-z]\w*$/), z.string()).default({}),
  profile: z.enum(['base', 'packages']).default('base'),
  // Workspace name or a deeper directory below $HOME; "..", absolute and hidden paths are refused
  workspace: z
    .string()
    .max(200)
    .refine((path) => path.split('/').every((part) => /^[\w-][\w.-]*$/.test(part)))
    .optional(),
})

const taskBody = z.object({
  tool: z.enum(['CLAUDE', 'OPENCODE']),
  prompt: z.string().min(1).max(20_000),
  // Empty is $HOME; otherwise the same rule as for a workspace
  directory: z.union([z.literal(''), sessionBody.shape.workspace.unwrap()]),
  mode: z.enum(['edits', 'auto']),
  conversation: z.uuid().optional(),
  resumes: z.boolean().optional(),
  env: sessionBody.shape.env,
  profile: sessionBody.shape.profile,
})

const toolBody = z.object({
  tool: z.enum(['claude', 'opencode']),
  version: z.string().regex(/^(image|latest|(?:\d{1,5}\.){2}\d{1,5})$/),
})

const cloneBody = z.object({
  cloneUrl: z
    .string()
    .regex(/^(https?:\/\/|git@)\S+$/)
    .optional(),
})

const attachQuery = z.object({
  cols: z.coerce.number().int().min(1).max(1000).default(80),
  rows: z.coerce.number().int().min(1).max(1000).default(24),
  readonly: z.enum(['0', '1']).default('0'),
})

/** Only the API holds the token. The runner owns the Docker socket, so it accepts nothing else. */
export async function buildServer(token: string, logger: FastifyServerOptions['logger'] = false) {
  const app = Fastify({ logger })
  const expected = Buffer.from(`Bearer ${token}`)

  app.addHook('onRequest', async (request, reply) => {
    if (request.url === '/health') return
    const given = Buffer.from(request.headers.authorization ?? '')
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
  })

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) return reply.code(400).send({ error: 'Invalid request' })
    if (error instanceof RunnerError) {
      request.log.warn({ error: error.message }, 'Runner operation failed')
      return reply.code(error.statusCode).send({ error: error.message })
    }
    return reply.send(error)
  })

  await app.register(websocket, { options: { maxPayload: 1024 * 1024 } })

  app.get('/health', async () => ({ status: 'ok' }))

  app.get('/users/:userId/stats', async (request) =>
    containerStats(z.object({ userId }).parse(request.params).userId),
  )

  app.put('/users/:userId/tasks/:name', async (request) => {
    const parameters = sessionParameters.parse(request.params)
    await startTask(parameters.userId, parameters.name, taskBody.parse(request.body))
    return { ok: true }
  })

  app.get('/users/:userId/tasks/:name', async (request) => {
    const parameters = sessionParameters.parse(request.params)
    return taskReport(parameters.userId, parameters.name)
  })

  app.delete('/users/:userId/tasks/:name', async (request) => {
    const parameters = sessionParameters.parse(request.params)
    await removeTask(parameters.userId, parameters.name)
    return { ok: true }
  })

  app.get('/users/:userId/environment', async (request) =>
    environmentStatus(z.object({ userId }).parse(request.params).userId),
  )

  app.get('/users/:userId/folders', async (request) =>
    listFolders(z.object({ userId }).parse(request.params).userId),
  )

  app.get('/users/:userId/activity', async (request) =>
    agentActivity(z.object({ userId }).parse(request.params).userId),
  )

  app.delete('/users/:userId/data', async (request) => {
    await removeUserData(z.object({ userId }).parse(request.params).userId)
    return { ok: true }
  })

  // Stops everything the user runs; the next session starts from a clean image
  app.delete('/users/:userId/container', async (request) => {
    await removeContainer(z.object({ userId }).parse(request.params).userId)
    return { ok: true }
  })

  app.get('/users/:userId/tools', async (request) =>
    listTools(z.object({ userId }).parse(request.params).userId),
  )

  app.put('/users/:userId/tools', async (request) => {
    const body = toolBody.parse(request.body)
    return applyTool(z.object({ userId }).parse(request.params).userId, body.tool, body.version)
  })

  app.put('/users/:userId/sessions/:name', async (request) => {
    const parameters = sessionParameters.parse(request.params)
    await ensureSession(parameters.userId, parameters.name, sessionBody.parse(request.body))
    return { ok: true }
  })

  app.delete('/users/:userId/sessions/:name', async (request) => {
    const parameters = sessionParameters.parse(request.params)
    await killSession(parameters.userId, parameters.name)
    return { ok: true }
  })

  app.post('/users/:userId/sessions/:name/command', async (request) => {
    const parameters = sessionParameters.parse(request.params)
    const { command } = z.object({ command: z.string().min(1).max(10_000) }).parse(request.body)
    await sendCommand(parameters.userId, parameters.name, command)
    return { ok: true }
  })

  app.get('/users/:userId/sessions/:name/attach', { websocket: true }, (socket, request) => {
    const parameters = sessionParameters.safeParse(request.params)
    const query = attachQuery.safeParse(request.query)
    if (!parameters.success || !query.success) {
      socket.close(4000, 'Invalid request')
      return
    }
    attach(socket, { ...parameters.data, ...query.data, readonly: query.data.readonly === '1' })
  })

  app.put('/users/:userId/workspaces/:workspace', async (request) => {
    const parameters = workspaceParameters.parse(request.params)
    const { cloneUrl } = cloneBody.parse(request.body ?? {})
    await createWorkspace(parameters.userId, parameters.workspace, cloneUrl)
    return { ok: true }
  })

  app.get('/users/:userId/workspaces/:workspace/git-status', async (request) => {
    const parameters = workspaceParameters.parse(request.params)
    return gitStatus(parameters.userId, parameters.workspace)
  })

  app.get('/users/:userId/workspaces/:workspace/files', async (request) => {
    const parameters = workspaceParameters.parse(request.params)
    return { entries: await listFiles(parameters.userId, parameters.workspace) }
  })

  return app
}
