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

export const TOUCH_KEYS = [
  { id: 'esc', label: 'Esc' },
  { id: 'tab', label: 'Tab' },
  // Switches the mode in Claude Code
  { id: 'shiftTab', label: '⇧Tab' },
  { id: 'interrupt', label: '^C' },
  { id: 'left', label: '←' },
  { id: 'up', label: '↑' },
  { id: 'down', label: '↓' },
  { id: 'right', label: '→' },
  { id: 'enter', label: '⏎' },
] as const

export type TouchKey = (typeof TOUCH_KEYS)[number]['id']

const ARROWS = { up: 'A', down: 'B', right: 'C', left: 'D' } as const

/** The bytes a keyboard sends; full-screen programs switch the arrows to application mode. */
export function keySequence(key: TouchKey, applicationCursor: boolean): string {
  switch (key) {
    case 'esc':
      return '\u001B'
    case 'tab':
      return '\t'
    case 'shiftTab':
      return '\u001B[Z'
    case 'interrupt':
      return '\u0003'
    case 'enter':
      return '\r'
    default:
      return `\u001B${applicationCursor ? 'O' : '['}${ARROWS[key]}`
  }
}
