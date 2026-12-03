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

import type { FitAddon } from '@xterm/addon-fit'
import type { Terminal } from '@xterm/xterm'

/**
 * xterm measures the character cell when the font family is set: the bundled web font has to be
 * loaded by then, or the grid keeps the size of the fallback font.
 */
export async function applyTerminalFont(
  term: Terminal,
  fitAddon: FitAddon,
  family: string,
  isDisposed: () => boolean,
) {
  const size = String(term.options.fontSize ?? 15)
  await Promise.all(
    ['400', '700'].map((weight) => document.fonts.load(`${weight} ${size}px "${family}"`)),
  ).catch(() => {
    // the fallback font stays usable
  })
  if (isDisposed()) return
  term.options.fontFamily = `"${family}", monospace`
  fitAddon.fit()
}
