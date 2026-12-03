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

/* eslint-disable @typescript-eslint/explicit-function-return-type, sonarjs/no-clear-text-protocols -- test fixtures */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { expireIdleSessions } from '../src/lib/session-reaper.js'

import type { FastifyInstance } from 'fastify'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

function fixture() {
  const session = {
    findMany: vi.fn(() => Promise.resolve([{ id: 's1', userId: 'u1', tmuxSession: 't1' }])),
    delete: vi.fn(() => Promise.resolve({})),
  }
  const fastify = { prisma: { session }, audit: vi.fn(), log: { warn: vi.fn() } }
  return { session, fastify: fastify as unknown as FastifyInstance }
}

describe('idle terminals', () => {
  it('closes what nobody used for a day and keeps it when the runner fails', async () => {
    const now = Date.parse('2026-12-04T12:00:00Z')
    const request = vi.fn(() => Promise.resolve(Response.json({ ok: true })))
    vi.stubGlobal('fetch', request)
    vi.stubEnv('RUNNER_URL', 'http://runner')
    const { session, fastify } = fixture()
    await expireIdleSessions(fastify, now)
    expect(JSON.stringify(session.findMany.mock.calls)).toContain('2026-12-03T12:00:00.000Z')
    expect(session.delete).toHaveBeenCalledOnce()

    request.mockImplementation(() => Promise.reject(new Error('down')))
    const failing = fixture()
    await expireIdleSessions(failing.fastify, now)
    expect(failing.session.delete).not.toHaveBeenCalled()
  })

  it('keeps terminals forever when switched off', async () => {
    vi.stubEnv('TERMINAL_IDLE_HOURS', '0')
    const { session, fastify } = fixture()
    await expireIdleSessions(fastify)
    expect(session.findMany).not.toHaveBeenCalled()
  })
})
