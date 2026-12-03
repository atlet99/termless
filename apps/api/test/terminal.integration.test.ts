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

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/require-await, @typescript-eslint/restrict-template-expressions -- test doubles */
import { mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { createSession } from '@termless/auth'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { WebSocket, WebSocketServer } from 'ws'

import { buildApp } from '../src/app.js'
import { recordingsSaved } from '../src/ws/terminal.js'

import type { AddressInfo } from 'node:net'

const REDIS = 'redis://fake'
const DEVELOPER = {
  id: 'dev',
  email: 'dev@example.com',
  displayName: null,
  role: 'DEVELOPER',
} as const
const SESSIONS_URL = '/api/v1/sessions'
const calls: string[] = []
const saved: object[] = []
const bodies: string[] = []
const frames: [string, boolean][] = []

// A stand-in runner: records REST calls and echoes terminal frames
const server = createServer((request, response) => {
  calls.push(`${request.method} ${request.url}`)
  request.on('data', (chunk: Buffer) => bodies.push(chunk.toString()))
  response.setHeader('content-type', 'application/json')
  response.end('{"ok":true}')
})
new WebSocketServer({ server }).on('connection', (socket, request) => {
  calls.push(`WS ${request.url} ${request.headers.authorization}`)
  socket.on('message', (data: Buffer, isBinary: boolean) => {
    frames.push([data.toString(), isBinary])
    socket.send(data, { binary: isBinary })
  })
})

const session = { id: 's1', userId: 'dev', tool: 'BASH', tmuxSession: 'termless-s1' }
const prisma: any = {
  $transaction: async (run: (client: unknown) => unknown) => run(prisma),
  $executeRaw: async () => 0,
  session: {
    findUnique: async () => session,
    update: async () => session,
    count: async () => 0,
    create: async ({ data }: { data: object }) => ({ ...data, id: 's2', tmuxSession: 'new' }),
  },
  sessionTemplate: {
    findFirst: async () => ({
      name: 'api',
      tool: 'BASH',
      workingDir: 'project/api',
      envVars: 'DEBUG=a=b',
      snippetIds: ['n1', 'n2'],
    }),
  },
  snippet: {
    findMany: async () => [
      { id: 'n2', command: 'second' },
      { id: 'n1', command: 'first' },
    ],
  },
  user: {
    findUnique: async () => ({ role: 'DEVELOPER' }),
    update: async ({ data }: { data: { role: string } }) => ({ id: 'u2', role: data.role }),
  },
  userEnvVar: { findMany: async () => [] },
  apiToken: { findUnique: async () => null },
  auditLog: { create: async () => ({}) },
  recording: {
    create: async ({ data }: { data: object }) => {
      saved.push(data)
      return data
    },
  },
  webhook: { findMany: async () => [] },
}

let app: Awaited<ReturnType<typeof buildApp>>

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  process.env.RUNNER_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.RUNNER_TOKEN = 'secret'
  app = await buildApp(prisma)
  await app.ready()
})

afterAll(async () => {
  await app.close()
  server.close()
})

describe('terminal bridge', () => {
  it('delivers keystrokes sent immediately, keeping frame types', async () => {
    const token = await createSession(REDIS, DEVELOPER, 60)
    const echoed: [string, boolean][] = []
    const socket: any = await app.injectWS(
      '/ws/terminal/s1',
      { headers: { cookie: `termless_session=${token}` } },
      {
        onInit: (ws: any) => {
          ws.on('message', (data: Buffer, isBinary: boolean) => {
            echoed.push([data.toString(), isBinary])
          })
        },
      },
    )
    socket.send(Buffer.from('ls\r'))
    socket.send('{"type":"resize","cols":90,"rows":20}')

    await expect.poll(() => echoed.length).toBe(2)
    expect(frames).toEqual([
      ['ls\r', true],
      ['{"type":"resize","cols":90,"rows":20}', false],
    ])
    expect(calls[0]).toBe('PUT /users/dev/sessions/termless-s1')
    expect(bodies[0]).toContain('"profile":"base"')
    expect(calls[1]).toBe('WS /users/dev/sessions/termless-s1/attach?readonly=0 Bearer secret')
    socket.terminate()
  })
})

describe('sudo permission', () => {
  it.each([
    ['OPERATOR', ['DELETE /users/u2/container']],
    ['VIEWER', []],
  ])('replaces the container only when the profile changes: DEVELOPER to %s', async (role, sent) => {
    const token = await createSession(
      REDIS,
      { id: 'boss', email: 'boss@example.com', displayName: null, role: 'ADMIN' },
      60,
    )
    calls.length = 0
    const response = await app.inject({
      method: 'PUT',
      url: '/api/v1/admin/users/u2/role',
      headers: { cookie: `termless_session=${token}` },
      payload: { role },
    })
    expect(response.statusCode).toBe(200)
    expect(calls).toEqual(sent)
  })
})

describe('sharing', () => {
  it('disconnects a viewer after the owner revokes the links', async () => {
    const token = await createSession(REDIS, DEVELOPER, 60)
    const headers = { cookie: `termless_session=${token}` }
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions/s1/share',
      headers,
      payload: { expiresIn: '1h' },
    })
    const { shareToken, url } = created.json<{ shareToken: string; url: string }>()
    expect(url).toBe(`/#/view/${shareToken}`)

    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    let closed: Promise<number> | undefined
    await app.injectWS(
      `/ws/view/${shareToken}`,
      {},
      {
        onInit: (socket) => {
          closed = new Promise((resolve) => socket.on('close', resolve))
        },
      },
    )
    await expect.poll(() => calls.some((call) => call.includes('readonly=1'))).toBe(true)
    await app.inject({ method: 'DELETE', url: '/api/v1/sessions/s1/share', headers })
    await vi.advanceTimersByTimeAsync(5000)
    expect(await closed).toBe(4003)
    vi.useRealTimers()
  })
})

describe('session templates', () => {
  it('applies directory, variables and start-up commands', async () => {
    const token = await createSession(REDIS, DEVELOPER, 60)
    calls.length = 0
    bodies.length = 0
    const response = await app.inject({
      method: 'POST',
      url: SESSIONS_URL,
      headers: { cookie: `termless_session=${token}` },
      payload: { tool: 'CLAUDE', templateId: 't1' },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json<{ tool: string }>().tool).toBe('BASH')
    expect(calls).toEqual([
      'PUT /users/dev/sessions/new',
      'POST /users/dev/sessions/new/command',
      'POST /users/dev/sessions/new/command',
    ])
    expect(JSON.parse(bodies[0] ?? '')).toMatchObject({
      workspace: 'project/api',
      env: { DEBUG: 'a=b' },
    })
    expect(bodies.slice(1)).toEqual(['{"command":"first"}', '{"command":"second"}'])
  })
})

describe('shutdown', () => {
  it('stores a running recording before the API exits', async () => {
    vi.stubEnv('RECORDINGS_DIR', await mkdtemp(path.join(tmpdir(), 'cast-')))
    const token = await createSession(REDIS, DEVELOPER, 60)
    // A real socket: the in-memory one of injectWS does not behave like TCP on shutdown
    const closing = await buildApp(prisma)
    const address = await closing.listen({ port: 0, host: '127.0.0.1' })
    calls.length = 0
    const socket = new WebSocket(`${address.replace('http', 'ws')}/ws/terminal/s1?record=true`, {
      headers: { cookie: `termless_session=${token}` },
    })
    socket.on('error', () => {
      // the server goes away
    })
    await expect.poll(() => calls.some((call) => call.startsWith('WS '))).toBe(true)
    await closing.close()
    await recordingsSaved()
    vi.unstubAllEnvs()
    expect(saved).toHaveLength(1)
  })
})

interface Spec {
  paths: Record<
    string,
    { post?: { requestBody: { content: Record<string, { schema: { properties: object } }> } } }
  >
}

describe('route schemas', () => {
  it('rejects an invalid body and describes bodies in the OpenAPI spec', async () => {
    const token = await createSession(REDIS, DEVELOPER, 60)
    const headers = { cookie: `termless_session=${token}` }
    const response = await app.inject({
      method: 'POST',
      url: SESSIONS_URL,
      headers,
      payload: { tool: 'zsh' },
    })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ error: 'Invalid request' })

    const document = await app.inject({ url: '/openapi.json', headers })
    const spec = document.json<Spec>()
    const body = spec.paths[SESSIONS_URL]?.post?.requestBody.content['application/json']
    expect(body?.schema.properties).toHaveProperty('tool')
  })
})

describe('revoked login', () => {
  it('closes an open terminal after logout', async () => {
    const token = await createSession(REDIS, DEVELOPER, 60)
    const headers = { cookie: `termless_session=${token}` }
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    let closed: Promise<number> | undefined
    calls.length = 0
    await app.injectWS(
      '/ws/terminal/s1',
      { headers },
      {
        onInit: (socket) => {
          closed = new Promise((resolve) => socket.on('close', resolve))
        },
      },
    )
    await expect.poll(() => calls.some((call) => call.startsWith('WS '))).toBe(true)
    await app.inject({ method: 'POST', url: '/auth/logout', headers })
    await vi.advanceTimersByTimeAsync(5000)
    expect(await closed).toBe(4003)
    vi.useRealTimers()
  })
})
