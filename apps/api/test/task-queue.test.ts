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

import { runTaskQueue } from '../src/lib/task-queue.js'

import type { FastifyInstance } from 'fastify'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

interface Row {
  id: string
  userId: string
  status: string
  result?: string
}

interface Where {
  id?: string
  status?: string | { in: string[] }
}

const matches = (row: Row, where: Where) =>
  (where.id === undefined || row.id === where.id) &&
  (where.status === undefined ||
    (typeof where.status === 'string'
      ? row.status === where.status
      : where.status.in.includes(row.status)))

/** Just enough of Prisma: rows filtered by id and status. */
function fixture(rows: Row[]) {
  const task = {
    findMany: vi.fn(({ where }: { where: Where }) =>
      Promise.resolve(rows.filter((r) => matches(r, where)).map((r) => ({ ...r }))),
    ),
    updateMany: vi.fn(({ where, data }: { where: Where; data: Partial<Row> }) => {
      const found = rows.filter((r) => matches(r, where))
      for (const row of found) Object.assign(row, data)
      return Promise.resolve({ count: found.length })
    }),
  }
  const prisma = {
    task,
    user: { findUnique: () => Promise.resolve({ role: 'DEVELOPER' }) },
    userEnvVar: { findMany: () => Promise.resolve([]) },
  }
  return { prisma, log: { warn: vi.fn() } } as unknown as FastifyInstance
}

const answer = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }))

describe('task queue', () => {
  it('runs one task per user at a time and keeps what it reported', async () => {
    vi.stubEnv('RUNNER_URL', 'http://runner')
    const rows: Row[] = [
      { id: 'a', userId: 'u', status: 'queued' },
      { id: 'b', userId: 'u', status: 'queued' },
    ]
    const request = vi.fn((_url: string, init: { method: string }) =>
      answer(
        init.method === 'GET'
          ? { state: 'finished', exitCode: 0, output: 'ok', diff: '' }
          : { ok: true },
      ),
    )
    vi.stubGlobal('fetch', request)
    await runTaskQueue(fixture(rows))
    expect(rows.map((r) => r.status)).toEqual(['running', 'queued'])
    await runTaskQueue(fixture(rows))
    expect(rows.map((r) => r.status)).toEqual(['done', 'running'])
    expect(rows[0]?.result).toBe('ok')
  })

  it('keeps a task waiting while the runner is away and fails one that cannot start', async () => {
    vi.stubEnv('RUNNER_URL', 'http://runner')
    const rows: Row[] = [{ id: 'a', userId: 'u', status: 'queued' }]
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('down'))),
    )
    await runTaskQueue(fixture(rows))
    expect(rows[0]?.status).toBe('queued')
    vi.stubGlobal(
      'fetch',
      vi.fn(() => answer({ error: 'Disk quota exceeded' }, 507)),
    )
    await runTaskQueue(fixture(rows))
    expect(rows[0]).toMatchObject({ status: 'failed', result: 'Disk quota exceeded' })
  })
})
