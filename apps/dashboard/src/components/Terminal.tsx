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

import { useTranslation } from 'react-i18next'
import { handleTerminalKey } from '../lib/terminal-keys'
import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import { useEffect, useRef, useState } from 'react'
import { copySelection, enableClipboard } from '../lib/terminal-clipboard'
import { applyTerminalFont } from '../lib/terminal-font'
import { openTerminalSocket } from '../lib/terminal-socket'
import { isComposing } from '../lib/ime'
import { keySequence, TOUCH_KEYS } from '../lib/key-sequence'
import { TERMINAL_THEMES } from '../lib/terminal-themes'
import { NavIcon } from './NavIcon'

// The addon needs #RRGGBB; readable on every terminal theme here
const SEARCH = {
  decorations: {
    matchBackground: '#3d59a1',
    activeMatchBackground: '#9a6a1f',
    matchOverviewRuler: '#3d59a1',
    activeMatchColorOverviewRuler: '#e0af68',
  },
}

interface TerminalViewProps {
  sessionId: string
  inviteToken?: string
  record?: boolean
  theme?: string
  fontFamily?: string
  fontSize?: number
  cursorStyle?: string
}

export function TerminalView({
  sessionId,
  inviteToken,
  record = false,
  theme = 'tokyo-night',
  fontFamily = 'JetBrains Mono',
  fontSize = 15,
  cursorStyle = 'block',
}: TerminalViewProps) {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const searchAddonRef = useRef<SearchAddon | null>(null)
  const [matches, setMatches] = useState<{ index: number; count: number } | null>(null)
  const [reconnectAttempt, setReconnectAttempt] = useState(0)
  const [isConnected, setIsConnected] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const closeSearch = () => {
    setShowSearch(false)
    setSearchQuery('')
    searchAddonRef.current?.clearDecorations()
    termRef.current?.focus()
  }

  useEffect(() => {
    if (!containerRef.current) return

    const termTheme = TERMINAL_THEMES[theme] ?? TERMINAL_THEMES['tokyo-night']
    if (!termTheme) return

    const term = new Terminal({
      cursorBlink: cursorStyle !== 'block',
      cursorStyle: cursorStyle as 'block' | 'underline' | 'bar',
      fontSize,
      fontFamily: 'monospace',
      // The search addon marks matches with decorations, which xterm still calls proposed
      allowProposedApi: true,
      // Option+B, Option+F, Option+Enter: Alt shortcuts of shells and AI tools on macOS
      macOptionIsMeta: true,
      theme: termTheme,
    })

    const fitAddon = new FitAddon()
    const webLinksAddon = new WebLinksAddon()
    const searchAddon = new SearchAddon()

    term.loadAddon(fitAddon)
    term.loadAddon(webLinksAddon)
    term.loadAddon(searchAddon)
    enableClipboard(term)
    searchAddonRef.current = searchAddon
    searchAddon.onDidChangeResults(({ resultIndex, resultCount }) => {
      setMatches({ index: resultIndex, count: resultCount })
    })

    term.open(containerRef.current)

    fitAddon.fit()
    // A terminal just opened or chosen takes the keyboard: no click needed before typing
    term.focus()
    termRef.current = term

    let connection: ReturnType<typeof openTerminalSocket> | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let attempt = 0
    let disposed = false

    function connect() {
      const parameters = new URLSearchParams({
        ...(inviteToken ? { inviteToken } : {}),
        ...(record ? { record: 'true' } : {}),
      })
      const query = parameters.size > 0 ? `?${parameters.toString()}` : ''
      connection = openTerminalSocket(term, `/ws/terminal/${sessionId}${query}`)
      const { socket } = connection

      socket.addEventListener('open', () => {
        attempt = 0
        setReconnectAttempt(0)
        setIsConnected(true)
        // tmux redraws the screen on attach
        term.reset()
      })

      socket.addEventListener('close', (event) => {
        if (disposed) return
        connection?.dispose()
        setIsConnected(false)
        // 4001/4003/4004: retrying cannot help
        if (event.code >= 4000 && event.code < 5000) {
          term.writeln(`\r\n\x1b[1;31m${event.reason}\x1b[0m\r`)
          return
        }
        attempt++
        setReconnectAttempt(attempt)
        reconnectTimer = setTimeout(connect, Math.min(1000 * 2 ** (attempt - 1), 30_000))
      })
    }

    connect()
    void applyTerminalFont(term, fitAddon, fontFamily, () => disposed)

    term.onSelectionChange(() => {
      const sel = term.getSelection()
      if (sel.length > 0) {
        navigator.clipboard.writeText(sel).catch(() => {
          void 0
        })
      }
    })

    term.attachCustomKeyEventHandler((e: KeyboardEvent) => {
      const modifier = e.ctrlKey || e.metaKey
      // Returning false without preventDefault leaves paste to the browser; xterm then applies
      // bracketed paste only when the application asked for it
      if (modifier && e.key.toLowerCase() === 'v') return false
      if (copySelection(term, e) || handleTerminalKey(term, e)) return false
      // Plain Ctrl+F belongs to the shell
      if (modifier && (e.metaKey || e.shiftKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        if (e.type === 'keydown') setShowSearch((prev) => !prev)
        return false
      }
      return true
    })

    const resizeObserver = new ResizeObserver(() => {
      fitAddon.fit()
    })
    resizeObserver.observe(containerRef.current)

    return () => {
      resizeObserver.disconnect()
      disposed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      connection?.dispose()
      term.dispose()
    }
  }, [sessionId, inviteToken, record, theme, fontFamily, fontSize, cursorStyle])

  return (
    <div
      className="relative flex h-full w-full flex-col"
      style={{ background: TERMINAL_THEMES[theme]?.background }}
    >
      {/* The padding stays outside the element the terminal is fitted to */}
      <div className="min-h-0 w-full flex-1 pl-3 pt-2">
        <div ref={containerRef} className="h-full w-full" />
      </div>
      {/* Touch screens only; an invitee with a keyboard never sees it */}
      <div className="hidden flex-shrink-0 gap-1 overflow-x-auto bg-[var(--color-surface)] p-1 pointer-coarse:flex">
        {TOUCH_KEYS.map((key) => (
          <button
            key={key.id}
            type="button"
            // Keeps the on-screen keyboard open
            onPointerDown={(e) => {
              e.preventDefault()
            }}
            onClick={() => {
              const term = termRef.current
              term?.input(keySequence(key.id, term.modes.applicationCursorKeysMode))
            }}
            className="h-10 min-w-9 flex-1 rounded border border-[var(--color-border)] px-1 font-mono text-xs text-[var(--color-text)] active:bg-[var(--color-selection-press)]"
          >
            {key.label}
          </button>
        ))}
      </div>
      {showSearch && (
        <div
          className="absolute top-2 right-2 flex items-center gap-2 rounded-lg px-3 py-2 shadow-lg"
          style={{
            background: 'var(--color-surface-2)',
            border: '1px solid var(--color-border)',
          }}
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              searchAddonRef.current?.findNext(e.target.value, SEARCH)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isComposing(e)) {
                if (e.shiftKey) {
                  searchAddonRef.current?.findPrevious(searchQuery, SEARCH)
                } else {
                  searchAddonRef.current?.findNext(searchQuery, SEARCH)
                }
              }
              if (e.key === 'Escape') {
                closeSearch()
              }
            }}
            placeholder={t('terminal.search')}
            className="w-48 bg-transparent text-sm outline-none"
            style={{ color: 'var(--color-text)' }}
            ref={(input) => {
              if (input) input.focus()
            }}
          />
          <span
            aria-live="polite"
            className="min-w-12 text-right text-xs tabular-nums text-[var(--color-text-dim)]"
          >
            {searchQuery !== '' && matches
              ? `${String(matches.index + 1)}/${String(matches.count)}`
              : ''}
          </span>
          <button
            type="button"
            aria-label={t('search.previous')}
            onClick={() => {
              searchAddonRef.current?.findPrevious(searchQuery, SEARCH)
            }}
            className="w-7 h-7 flex items-center justify-center rounded text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)]"
          >
            <NavIcon icon="up" size={14} />
          </button>
          <button
            type="button"
            aria-label={t('search.next')}
            onClick={() => {
              searchAddonRef.current?.findNext(searchQuery, SEARCH)
            }}
            className="w-7 h-7 flex items-center justify-center rounded text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)]"
          >
            <NavIcon icon="down" size={14} />
          </button>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={closeSearch}
            className="w-7 h-7 flex items-center justify-center rounded text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)]"
          >
            <NavIcon icon="close" size={14} />
          </button>
        </div>
      )}
      {!isConnected && reconnectAttempt > 0 && (
        <div
          className="absolute inset-0 flex items-center justify-center backdrop-blur-sm"
          style={{ background: 'var(--color-overlay)' }}
        >
          <div className="flex flex-col items-center gap-3">
            <div
              className="h-8 w-8 animate-spin rounded-full border-2"
              style={{
                borderColor: 'var(--color-text-dim)',
                borderTopColor: 'var(--color-accent)',
              }}
            />
            <p className="text-sm text-[var(--color-text-dim)]">
              Reconnecting... (attempt {reconnectAttempt})
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
