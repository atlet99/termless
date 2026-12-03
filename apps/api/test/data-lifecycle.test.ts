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

/* eslint-disable @typescript-eslint/require-await -- test doubles */
import { access, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { applyRetention, eraseUser } from '../src/lib/data-lifecycle.js'

import type { FastifyInstance } from 'fastify'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

type Mock = ReturnType<typeof vi.fn>

interface Fixture {
  file: string
  prisma: {
    user: { delete: Mock }
    recording: { deleteMany: Mock }
    auditLog: { deleteMany: Mock }
  }
  fastify: FastifyInstance
}

async function fixture(): Promise<Fixture> {
  const file = path.join(await mkdtemp(path.join(tmpdir(), 'rec-')), 'a.cast')
  await writeFile(file, 'x')
  const prisma = {
    user: { findUnique: vi.fn(async () => ({ id: 'u2' })), delete: vi.fn(async () => ({})) },
    apiToken: { deleteMany: vi.fn(async () => ({})) },
    recording: {
      findMany: vi.fn(async () => [{ filePath: file }]),
      deleteMany: vi.fn(async () => ({})),
    },
    auditLog: { deleteMany: vi.fn(async () => ({})) },
  }
  const internalAdapter = { deleteUserSessions: vi.fn(() => Promise.resolve()) }
  const auth = { $context: Promise.resolve({ internalAdapter }) }
  const fastify = { prisma, auth, log: { error: vi.fn() } } as unknown as FastifyInstance
  return { file, prisma, fastify }
}

describe('user erasure', () => {
  it('removes container data and recording files before the account', async () => {
    const { file, prisma, fastify } = await fixture()
    const urls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url)
      return Response.json({ ok: true })
    })
    expect(await eraseUser(fastify, 'u2')).toBe(true)
    expect(urls[0]).toMatch(/\/users\/u2\/data$/)
    await expect(access(file)).rejects.toThrow('ENOENT')
    expect(prisma.user.delete).toHaveBeenCalledOnce()
  })

  it('keeps the account when the runner fails, so that deletion can be repeated', async () => {
    const { prisma, fastify } = await fixture()
    vi.stubGlobal('fetch', async () => Response.json({ error: 'down' }, { status: 502 }))
    await expect(eraseUser(fastify, 'u2')).rejects.toThrow('down')
    expect(prisma.user.delete).not.toHaveBeenCalled()
  })
})

describe('retention', () => {
  it('keeps everything unless a period is configured', async () => {
    const { prisma, fastify } = await fixture()
    await applyRetention(fastify)
    expect(prisma.recording.deleteMany).not.toHaveBeenCalled()
    expect(prisma.auditLog.deleteMany).not.toHaveBeenCalled()
  })

  it('deletes what is older than the period', async () => {
    const { file, prisma, fastify } = await fixture()
    vi.stubEnv('RECORDING_RETENTION_DAYS', '30')
    await applyRetention(fastify, Date.parse('2026-03-31T00:00:00Z'))
    expect(prisma.recording.deleteMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: new Date('2026-03-01T00:00:00Z') } },
    })
    await expect(access(file)).rejects.toThrow('ENOENT')
  })
})
