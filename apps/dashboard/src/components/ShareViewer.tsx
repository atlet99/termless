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

import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { closedState, type ViewerState } from '../lib/viewer-state'
import { PRIMARY } from './ui'
import { applyTerminalFont } from '../lib/terminal-font'
import { openTerminalSocket } from '../lib/terminal-socket'
import { TERMINAL_THEMES } from '../lib/terminal-themes'

interface ShareViewerProps {
  shareToken: string
}

export function ShareViewer({ shareToken }: ShareViewerProps) {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<ViewerState>('connecting')

  useEffect(() => {
    if (!containerRef.current) return

    const term = new Terminal({
      cursorBlink: false,
      fontSize: 15,
      fontFamily: 'monospace',
      theme: TERMINAL_THEMES['tokyo-night'] ?? {},
      disableStdin: true,
    })

    const fitAddon = new FitAddon()
    const webLinksAddon = new WebLinksAddon()

    term.loadAddon(fitAddon)
    term.loadAddon(webLinksAddon)

    term.open(containerRef.current)

    fitAddon.fit()
    let disposed = false
    void applyTerminalFont(term, fitAddon, 'JetBrains Mono', () => disposed)

    const connection = openTerminalSocket(term, `/ws/view/${shareToken}`)

    connection.socket.addEventListener('open', () => {
      // tmux redraws the screen on attach
      term.reset()
      setState('live')
    })

    connection.socket.addEventListener('close', (event) => {
      if (!disposed) setState(closedState(event.code))
    })

    const resizeObserver = new ResizeObserver(() => {
      fitAddon.fit()
    })
    resizeObserver.observe(containerRef.current)

    return () => {
      disposed = true
      resizeObserver.disconnect()
      connection.dispose()
      term.dispose()
    }
  }, [shareToken])

  return (
    <div className="h-screen flex flex-col bg-[var(--color-bg)]">
      <header className="px-4 py-2 flex items-center gap-2 border-b border-[var(--color-border)]">
        <h1 className="text-sm font-medium text-[var(--color-text)]">{t('app.title')}</h1>
        <span className="px-2 py-0.5 text-xs rounded bg-[var(--color-yellow-muted)] text-[var(--color-yellow)]">
          {t('share.readOnly')}
        </span>
      </header>
      <div className="relative flex-1 min-h-0">
        <div ref={containerRef} className="h-full" />
        {(state === 'ended' || state === 'lost') && (
          <div
            role="alert"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 text-center bg-[var(--color-overlay)]"
          >
            <p className="text-sm text-[var(--color-text)]">{t(`share.${state}`)}</p>
            {state === 'lost' && (
              <button
                type="button"
                className={PRIMARY}
                onClick={() => {
                  window.location.reload()
                }}
              >
                {t('common.retry')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
