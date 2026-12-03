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

import { useEffect } from 'react'

import type { Terminal } from '@xterm/xterm'

/** True for a key pressed inside a terminal: the page's own shortcuts must leave it alone. */
export const isTerminalKey = (event: KeyboardEvent) =>
  event.target instanceof Element && event.target.closest('.xterm') !== null

/**
 * Keys that need help to reach the program. Returns true when the event was handled here.
 * Shift+Enter sends ESC CR, which Claude Code and opencode read as "new line".
 */
export function handleTerminalKey(term: Terminal, event: KeyboardEvent): boolean {
  if (event.key !== 'Enter' || !event.shiftKey || event.ctrlKey || event.metaKey) return false
  event.preventDefault()
  if (event.type === 'keydown') term.input('\u001B\r')
  return true
}

/** The browser asks before a shortcut or a click leaves the page with a terminal open. */
export function useLeaveGuard(active: boolean) {
  useEffect(() => {
    if (!active) return
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', ask)
    return () => {
      window.removeEventListener('beforeunload', ask)
    }
  }, [active])
}

interface KeyboardLock {
  lock?: () => Promise<void>
  unlock?: () => void
}

/**
 * Full screen with the keyboard locked (Chromium): Ctrl+W, Ctrl+T, Ctrl+N and Esc reach the
 * terminal too. Holding Esc leaves it. Other browsers only get full screen.
 */
export async function toggleFullKeyboard(): Promise<void> {
  const keyboard = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard
  if (document.fullscreenElement) {
    keyboard?.unlock?.()
    await document.exitFullscreen()
    return
  }
  await document.documentElement.requestFullscreen()
  await keyboard?.lock?.()
}

/** Gives the keyboard back to the shown terminal, after a dialog took it. */
export function focusTerminal() {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>('.xterm-helper-textarea')?.focus()
  })
}
