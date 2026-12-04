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
import { NavIcon } from './NavIcon'

export type NavItem =
  | 'terminal'
  | 'sessions'
  | 'tasks'
  | 'workspaces'
  | 'templates'
  | 'recordings'
  | 'webhooks'
  | 'env-vars'
  | 'snippets'
  | 'logs'
  | 'admin'
  | 'settings'

interface SidebarProps {
  active: NavItem
  onNav: (item: NavItem) => void
  collapsed: boolean
  onToggle: () => void
  onNewSession: (tool: string) => void
  isAdmin: boolean
}

export interface NavEntry {
  id: NavItem
  labelKey: string
  icon: string
  admin?: true
  /** Starts a new group: a line is drawn above it. */
  first?: true
}

export const NAV_ITEMS: NavEntry[] = [
  { id: 'terminal', labelKey: 'sidebar.terminal', icon: 'terminal' },
  { id: 'sessions', labelKey: 'sidebar.sessions', icon: 'sessions' },
  { id: 'tasks', labelKey: 'sidebar.tasks', icon: 'tasks' },
  { id: 'workspaces', labelKey: 'sidebar.workspaces', icon: 'workspaces' },
  { id: 'recordings', labelKey: 'sidebar.recordings', icon: 'recordings' },
  { id: 'templates', labelKey: 'sidebar.templates', icon: 'templates', first: true },
  { id: 'snippets', labelKey: 'sidebar.snippets', icon: 'snippets' },
  { id: 'env-vars', labelKey: 'sidebar.envVars', icon: 'vars' },
  { id: 'webhooks', labelKey: 'sidebar.webhooks', icon: 'webhooks' },
  { id: 'logs', labelKey: 'sidebar.logs', icon: 'logs', admin: true, first: true },
  { id: 'admin', labelKey: 'sidebar.admin', icon: 'admin', admin: true },
]

export function Sidebar({
  active,
  onNav,
  collapsed,
  onToggle,
  onNewSession,
  isAdmin,
}: SidebarProps) {
  const { t } = useTranslation()

  const allItems = NAV_ITEMS.filter((item) => isAdmin || !item.admin)

  if (collapsed) {
    return (
      <nav
        className="bg-[var(--color-surface)] border-r border-[var(--color-border)] flex flex-col items-center overflow-y-auto flex-shrink-0 transition-all duration-300"
        style={{ width: 80 }}
      >
        <button
          type="button"
          onClick={onToggle}
          className="mt-2 mb-1 w-10 h-10 rounded-full flex items-center justify-center text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)] transition-colors"
          title={t('sidebar.expand')}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 4l4 4-4 4" />
          </svg>
        </button>

        {/* New session button */}
        <div className="py-1">
          <button
            type="button"
            onClick={() => {
              onNewSession('ASK')
            }}
            title={t('sidebar.newSession')}
            className="w-14 h-14 rounded-2xl flex items-center justify-center cursor-pointer transition-all border-none"
            style={{
              background: 'var(--color-accent-hover)',
              color: 'var(--color-accent)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--color-accent)'
              e.currentTarget.style.color = 'var(--color-text-inverse)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--color-accent-hover)'
              e.currentTarget.style.color = 'var(--color-accent)'
            }}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 3v10M3 8h10" />
            </svg>
          </button>
        </div>

        <span className="w-8 h-px bg-[var(--color-border)] mb-1" />

        {/* Nav items */}
        {allItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onNav(item.id)
            }}
            title={t(item.labelKey)}
            className={`w-20 h-12 flex-shrink-0 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors relative ${
              active === item.id
                ? 'text-[var(--color-accent)]'
                : 'text-[var(--color-text-dim)] hover:text-[var(--color-text)]'
            }`}
          >
            {active === item.id && (
              <span className="absolute w-14 h-8 rounded-full bg-[var(--color-accent-hover)]" />
            )}
            <span className="relative z-10">
              <NavIcon icon={item.icon} />
            </span>
            <span className="relative z-10 text-[10px] font-medium">
              {t(item.labelKey).split(' ')[0]}
            </span>
          </button>
        ))}

        <span className="flex-1" />

        {/* Settings at bottom */}
        <button
          type="button"
          onClick={() => {
            onNav('settings')
          }}
          title={t('sidebar.settings')}
          className={`w-20 h-14 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors mb-2 ${
            active === 'settings'
              ? 'text-[var(--color-accent)]'
              : 'text-[var(--color-text-dim)] hover:text-[var(--color-text)]'
          }`}
        >
          <NavIcon icon="settings" />
          <span className="text-[10px] font-medium">{t('sidebar.settings').split(' ')[0]}</span>
        </button>
      </nav>
    )
  }

  return (
    <nav
      className="bg-[var(--color-surface)] border-r border-[var(--color-border)] flex flex-col overflow-hidden flex-shrink-0 transition-all duration-300"
      style={{ width: 240 }}
    >
      {/* Header */}
      <div className="h-11 flex items-center px-5 flex-shrink-0">
        <span className="flex-1 text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-widest">
          {t('sidebar.navigation')}
        </span>
        <button
          type="button"
          onClick={onToggle}
          className="text-[var(--color-text-dim)] hover:text-[var(--color-text)] transition-colors"
          title={t('sidebar.collapse')}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M10 4L6 8l4 4" />
          </svg>
        </button>
      </div>

      {/* New session button */}
      <div className="px-4 pb-3">
        <button
          type="button"
          onClick={() => {
            onNewSession('ASK')
          }}
          className="w-full h-12 rounded-[14px] flex items-center justify-center gap-2 text-[13px] font-bold cursor-pointer transition-all border-none"
          style={{
            background: 'var(--color-accent)',
            color: 'var(--color-text-inverse)',
            boxShadow: '0 3px 8px rgba(0,0,0,0.3)',
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 3v10M3 8h10" />
          </svg>
          {t('sidebar.newSession')}
        </button>
      </div>

      {/* Nav items */}
      <div className="flex-1 overflow-y-auto pb-2">
        {allItems.map((item) => (
          <div key={item.id}>
            {item.first && <span className="block h-px mx-5 my-2 bg-[var(--color-border)]" />}
            <button
              type="button"
              onClick={() => {
                onNav(item.id)
              }}
              aria-current={active === item.id ? 'page' : undefined}
              className={`w-full h-10 flex items-center gap-3 px-4 cursor-pointer transition-colors rounded-full mx-3 ${
                active === item.id
                  ? 'text-[var(--color-accent)] bg-[var(--color-accent-hover)]'
                  : 'text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)]'
              }`}
              style={{ width: 'calc(100% - 24px)' }}
            >
              <NavIcon icon={item.icon} />
              <span className="text-sm font-medium truncate">{t(item.labelKey)}</span>
            </button>
          </div>
        ))}
      </div>

      <span className="h-px bg-[var(--color-border)] mx-4" />

      {/* Settings */}
      <div className="px-3 py-2 flex-shrink-0">
        <button
          type="button"
          onClick={() => {
            onNav('settings')
          }}
          className={`w-full h-10 flex items-center gap-3 px-4 cursor-pointer transition-colors rounded-full ${
            active === 'settings'
              ? 'text-[var(--color-accent)] bg-[var(--color-accent-hover)]'
              : 'text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)]'
          }`}
          style={{ width: 'calc(100% - 24px)' }}
        >
          <NavIcon icon="settings" />
          <span className="text-sm font-medium">{t('sidebar.settings')}</span>
        </button>
      </div>
    </nav>
  )
}
