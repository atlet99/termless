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

import { ClipboardAddon } from '@xterm/addon-clipboard'

import type { Terminal } from '@xterm/xterm'

const copy = (text: string) =>
  navigator.clipboard.writeText(text).catch(() => {
    // the browser refuses without focus: selecting the text still copies it
  })

/**
 * Lets programs in the terminal ("c to copy" of Claude Code, tmux) fill the clipboard through
 * OSC 52. Reading it is refused: output of a command must not obtain what the user copied.
 */
export function enableClipboard(term: Terminal) {
  term.loadAddon(
    new ClipboardAddon(undefined, {
      readText: () => '',
      writeText: async (_selection, text) => {
        await copy(text)
      },
    }),
  )
}

/** Ctrl+Shift+C copies the selection where Ctrl+C belongs to the shell (Linux, Windows). */
export function copySelection(term: Terminal, event: KeyboardEvent): boolean {
  if (!(event.ctrlKey && event.shiftKey && event.code === 'KeyC') || !term.hasSelection()) {
    return false
  }
  event.preventDefault()
  if (event.type === 'keydown') void copy(term.getSelection())
  return true
}
