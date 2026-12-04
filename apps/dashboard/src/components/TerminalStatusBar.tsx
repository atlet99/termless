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

import { toggleFullKeyboard } from '../lib/terminal-keys'
import { useTranslation } from 'react-i18next'
import { ToolBadge } from './ToolBadge'

interface TerminalStatusBarProps {
  tool: string | undefined
  onKill?: () => void
  onToggleSystem?: () => void
  fontSize?: number
  onFontSize?: (size: number) => void
}

export function TerminalStatusBar({
  tool,
  onKill,
  onToggleSystem,
  fontSize = 15,
  onFontSize,
}: TerminalStatusBarProps) {
  const { t } = useTranslation()
  return (
    <div className="h-7 pointer-coarse:h-12 flex-shrink-0 bg-[var(--color-surface)] border-t border-[var(--color-border)] flex items-center px-3 gap-3 whitespace-nowrap">
      {onToggleSystem && (
        <>
          {/* System panel toggle */}
          <button
            type="button"
            onClick={onToggleSystem}
            className="w-6 h-6 pointer-coarse:w-11 pointer-coarse:h-11 flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
            title={t('terminal.toggleSystem')}
            aria-label={t('terminal.toggleSystem')}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 6l5 5 5-5" />
            </svg>
          </button>
          <span className="w-px h-3.5 bg-[var(--color-border)]" />
        </>
      )}

      {/* Tool badge */}
      {tool && <ToolBadge tool={tool} />}

      {/* Spacer */}
      <span className="flex-1" />

      {/* Right actions */}
      <div className="flex items-center gap-1">
        {onFontSize &&
          [
            { step: -1, text: 'A−', label: t('terminal.fontSmaller') },
            { step: 1, text: 'A+', label: t('terminal.fontLarger') },
          ].map(({ step, text, label }) => (
            <button
              key={step}
              type="button"
              aria-label={label}
              title={`${label} (${String(fontSize)}px)`}
              disabled={fontSize + step < 12 || fontSize + step > 28}
              onClick={() => {
                onFontSize(fontSize + step)
              }}
              className="px-2 py-0.5 pointer-coarse:py-3 text-[0.6875rem] border border-[var(--color-border)] rounded text-[var(--color-text-dim)] hover:text-[var(--color-text)] disabled:opacity-40 transition-colors"
            >
              {text}
            </button>
          ))}
        <button
          type="button"
          onClick={() => {
            toggleFullKeyboard().catch(() => {
              // the browser refused full screen: nothing changes
            })
          }}
          title={t('terminal.fullKeysHint')}
          className="px-2 py-0.5 pointer-coarse:py-3 text-[0.6875rem] border border-[var(--color-border)] rounded text-[var(--color-text-dim)] hover:text-[var(--color-text)] transition-colors"
        >
          ⛶ {t('terminal.keys')}
        </button>
        {onKill && (
          <button
            type="button"
            onClick={onKill}
            className="px-2 py-0.5 pointer-coarse:py-3 text-[0.625rem] border border-[var(--color-border)] rounded text-[var(--color-text-dim)] hover:border-[var(--color-red)] hover:text-[var(--color-red)] transition-colors"
          >
            {t('terminal.kill')}
          </button>
        )}
      </div>
    </div>
  )
}
