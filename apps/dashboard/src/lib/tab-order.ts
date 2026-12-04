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

/** The ids after the tab `id` took the place of the tab at `index`. */
export function moveTab(ids: string[], id: string, index: number): string[] {
  const from = ids.indexOf(id)
  if (from === -1 || index < 0 || index >= ids.length || from === index) return ids
  const next = ids.toSpliced(from, 1)
  next.splice(index, 0, id)
  return next
}

export const TAB_COLORS = {
  red: '#f7768e',
  orange: '#ff9e64',
  yellow: '#e0af68',
  green: '#9ece6a',
  blue: '#7aa2f7',
  purple: '#bb9af7',
} as const

export type TabColor = keyof typeof TAB_COLORS

/** The tab a key leads to from `index`, or nothing for other keys. */
export function neighbourTab(key: string, index: number, length: number): number | undefined {
  switch (key) {
    case 'ArrowLeft':
      return (index - 1 + length) % length
    case 'ArrowRight':
      return (index + 1) % length
    case 'Home':
      return 0
    case 'End':
      return length - 1
    default:
      return undefined
  }
}
