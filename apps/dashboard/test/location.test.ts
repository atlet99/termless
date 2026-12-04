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

import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { readLocation, useLocationSync, writeLocation } from '../src/lib/location'

describe('location', () => {
  it('reads what it writes and nothing it does not know', () => {
    for (const place of [
      { section: 'tasks' as const, terminal: null },
      { section: 'sessions' as const, terminal: 'abc-1' },
    ]) {
      expect(readLocation(writeLocation(place))).toEqual(place)
    }
    expect(readLocation('')).toEqual({ section: 'sessions', terminal: null })
    expect(readLocation('#/t/../x').terminal).toBeNull()
    expect(readLocation('#/admin/audit').section).toBe('logs')
  })

  it('follows the address and writes it', () => {
    const show = vi.fn()
    const { rerender } = renderHook(
      ({ terminal }: { terminal: string | null }) => {
        useLocationSync({ section: 'tasks', terminal }, show)
      },
      { initialProps: { terminal: null as string | null } },
    )
    expect(window.location.hash).toBe('#/tasks')
    rerender({ terminal: 'x1' })
    expect(window.location.hash).toBe('#/t/x1')
    act(() => {
      window.history.replaceState(null, '', '#/snippets')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(show).toHaveBeenCalledWith({ section: 'snippets', terminal: null })
  })
})
