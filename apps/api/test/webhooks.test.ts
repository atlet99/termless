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

/* eslint-disable @typescript-eslint/require-await, sonarjs/hardcoded-secret-signatures -- test doubles and a test key */
import crypto from 'node:crypto'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { postToPublicUrl } from '../src/lib/net.js'
import { triggerWebhook } from '../src/routes/webhooks/index.js'

import type { FastifyInstance } from 'fastify'

vi.mock('../src/lib/net.js', () => ({ postToPublicUrl: vi.fn(), isForbiddenUrl: () => false }))

const post = vi.mocked(postToPublicUrl)
const updateMany = vi.fn(async () => ({ count: 1 }))
const fastify = {
  log: { warn: vi.fn(), error: vi.fn() },
  prisma: {
    webhook: {
      findMany: async () => [{ id: 'w1', url: 'https://hooks.test', secret: 'key' }],
      updateMany,
    },
  },
} as unknown as FastifyInstance

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('webhook delivery', () => {
  it('signs the body', async () => {
    post.mockResolvedValue(204)
    await triggerWebhook(fastify, 'session.created', { sessionId: 's1' }, 'u1')
    const [, headers = {}, body = ''] = post.mock.calls[0] ?? []
    const signature = crypto.createHmac('sha256', 'key').update(body).digest('hex')
    expect(headers['x-termless-signature']).toBe(`sha256=${signature}`)
  })

  it('retries after 5, 25 and 125 seconds, then marks the webhook as failing', async () => {
    vi.useFakeTimers()
    post.mockResolvedValue(500)
    await triggerWebhook(fastify, 'session.created', {}, 'u1')
    for (const [delay, calls] of [
      [4999, 1],
      [1, 2],
      [25_000, 3],
    ] as const) {
      await vi.advanceTimersByTimeAsync(delay)
      expect(post).toHaveBeenCalledTimes(calls)
    }
    expect(updateMany).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(125_000)
    expect(post).toHaveBeenCalledTimes(4)
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'w1', failing: false },
      data: { failing: true },
    })
  })
})
