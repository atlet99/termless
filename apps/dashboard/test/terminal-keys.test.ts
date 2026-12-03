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

import { describe, expect, it, vi } from 'vitest'

import { handleTerminalKey, isTerminalKey } from '../src/lib/terminal-keys'
import type { Terminal } from '@xterm/xterm'

const key = (init: KeyboardEventInit, type = 'keydown') => new KeyboardEvent(type, init)

describe('terminal keys', () => {
  it('turns Shift+Enter into ESC CR once and leaves other keys to xterm', () => {
    const input = vi.fn()
    const term = { input } as unknown as Terminal
    expect(handleTerminalKey(term, key({ key: 'Enter', shiftKey: true }))).toBe(true)
    expect(handleTerminalKey(term, key({ key: 'Enter', shiftKey: true }, 'keyup'))).toBe(true)
    expect(input).toHaveBeenCalledExactlyOnceWith('\u001B\r')
    expect(handleTerminalKey(term, key({ key: 'Enter' }))).toBe(false)
  })

  it('knows when a key was pressed inside a terminal', () => {
    document.body.innerHTML = '<div class="xterm"><textarea></textarea></div><input>'
    const press = (selector: string) => {
      let inside = false
      const target = document.querySelector(selector)
      target?.addEventListener('keydown', (event) => {
        inside = isTerminalKey(event as KeyboardEvent)
      })
      target?.dispatchEvent(key({ key: 'k', ctrlKey: true, bubbles: true }))
      return inside
    }
    expect(press('textarea')).toBe(true)
    expect(press('input')).toBe(false)
  })
})
