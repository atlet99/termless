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

import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Group, Panel, Separator } from 'react-resizable-panels'

interface SplitTerminalsProps {
  first: ReactNode
  second: ReactNode
  /** Terminals that can stand on the second side. */
  choices: { id: string; name: string }[]
  secondId: string
  onPick: (id: string) => void
  /** Closes the second side only: its terminal keeps running. */
  onClose: () => void
}

export default function SplitTerminals({
  first,
  second,
  choices,
  secondId,
  onPick,
  onClose,
}: SplitTerminalsProps) {
  const { t } = useTranslation()
  // Side by side where there is room, one above the other on a phone held upright
  const [stacked] = useState(() => window.innerWidth < window.innerHeight)

  return (
    <Group orientation={stacked ? 'vertical' : 'horizontal'} className="h-full">
      <Panel defaultSize="50%" minSize="20%">
        {first}
      </Panel>
      <Separator
        className={`${stacked ? 'h-1.5' : 'w-1.5'} bg-[var(--color-border)] hover:bg-[var(--color-accent)] transition-colors`}
      />
      <Panel defaultSize="50%" minSize="20%">
        <div className="h-full flex flex-col">
          <div className="h-8 flex-shrink-0 flex items-center gap-2 px-2 bg-[var(--color-surface)] border-b border-[var(--color-border)]">
            <select
              aria-label={t('split.choose')}
              value={secondId}
              onChange={(e) => {
                onPick(e.target.value)
              }}
              className="min-w-0 flex-1 bg-transparent text-xs font-mono text-[var(--color-text)]"
            >
              {choices.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('split.close')}
              title={t('split.close')}
              className="w-6 h-6 text-[var(--color-text-dim)] hover:text-[var(--color-text)]"
            >
              &times;
            </button>
          </div>
          <div className="flex-1 min-h-0">{second}</div>
        </div>
      </Panel>
    </Group>
  )
}
