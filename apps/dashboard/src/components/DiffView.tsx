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

import { diffLineKind, type DiffLine } from '../lib/diff'

const STYLES: Record<DiffLine, string> = {
  added: 'text-[var(--color-green)] bg-[var(--color-green-muted)]',
  removed: 'text-[var(--color-red)] bg-[var(--color-red-muted)]',
  hunk: 'text-[var(--color-accent)]',
  file: 'font-bold text-[var(--color-text)]',
  plain: 'text-[var(--color-text-dim)]',
}

export function DiffView({ diff }: { diff: string }) {
  return (
    <pre className="max-h-[32rem] overflow-auto rounded-lg p-3 text-xs font-mono bg-[var(--color-bg)]">
      {diff.split('\n').map((line, index) => (
        // The lines never move: their position is their identity
        // biome-ignore lint/suspicious/noArrayIndexKey: static text
        <div key={index} className={STYLES[diffLineKind(line)]}>
          {line || ' '}
        </div>
      ))}
    </pre>
  )
}
