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

import { lazy, Suspense, type ComponentProps } from 'react'
import { TERMINAL_THEMES } from '../lib/terminal-themes'
import type { TerminalView as View } from './Terminal'

/** The terminal and xterm with it: fetched when a terminal is shown, or ahead of time. */
export const loadTerminal = () => import('./Terminal')

const Terminal = lazy(async () => ({ default: (await loadTerminal()).TerminalView }))

export function TerminalView(props: ComponentProps<typeof View>) {
  const background = TERMINAL_THEMES[props.theme ?? 'tokyo-night']?.background
  return (
    <Suspense fallback={<div className="h-full" style={{ background }} />}>
      <Terminal {...props} />
    </Suspense>
  )
}
