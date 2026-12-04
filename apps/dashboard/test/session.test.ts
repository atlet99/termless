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

import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../src/lib/api'
import { queryClient } from '../src/lib/query-client'
import { useAuthStore } from '../src/stores/auth'

const user = { id: 'u1', email: 'a@b.c', displayName: null, role: 'ADMIN' }
const refuse = () =>
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(Response.json({}, { status: 401 }))),
  )

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('an expired session', () => {
  it('signs the page out and forgets what was fetched', async () => {
    useAuthStore.getState().setUser(user)
    queryClient.setQueryData(['snippets'], ['mine'])
    refuse()
    await expect(api.get('/api/v1/snippets')).rejects.toThrow()
    expect(useAuthStore.getState()).toMatchObject({ user: null, expired: true })
    expect(queryClient.getQueryData(['snippets'])).toBeUndefined()
  })

  it('is not what a wrong password means', async () => {
    useAuthStore.getState().setUser(user)
    refuse()
    await expect(api.login('a@b.c', 'wrong')).rejects.toThrow()
    expect(useAuthStore.getState().user).not.toBeNull()
  })
})
