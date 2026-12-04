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

import { moveTab, neighbourTab, TAB_COLORS, type TabColor } from '../lib/tab-order'
import { useCallback, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AgentState } from '../lib/agent-activity'
import { AgentBadge } from './AgentBadge'
import { TabMenu, type TabMenuItem } from './TabMenu'
import { TabNameInput } from './TabNameInput'

interface TerminalTab {
  id: string
  name: string
  tool: string
  color?: TabColor | null
  agent?: AgentState | undefined
}

interface TerminalTabBarProps {
  tabs: TerminalTab[]
  activeId: string | null
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onCloseMany?: (ids: string[]) => void
  onAdd: () => void
  /** An empty name returns the tab to its automatic label. */
  onRename?: (id: string, name: string) => void
  onColor?: (id: string, color: TabColor | null) => void
  onDuplicate?: (id: string) => void
  onReorder?: (ids: string[]) => void
  onBack?: () => void
  actions?: ReactNode
}

function getToolColor(tool: string): string {
  switch (tool) {
    case 'OPENCODE':
      return 'var(--color-tool-opencode)'
    case 'CLAUDE':
      return 'var(--color-tool-claude)'
    case 'BASH':
      return 'var(--color-tool-bash)'
    default:
      return 'var(--color-text-dim)'
  }
}

export function TerminalTabBar({
  tabs,
  activeId,
  onSelect,
  onClose,
  onCloseMany,
  onAdd,
  onRename,
  onColor,
  onDuplicate,
  onReorder,
  onBack,
  actions,
}: TerminalTabBarProps) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<string | null>(null)
  const [dragged, setDragged] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const closeMenu = useCallback(() => {
    setMenu(null)
  }, [])
  const ids = tabs.map((tab) => tab.id)

  const move = (id: string, index: number) => {
    const next = moveTab(ids, id, index)
    if (next !== ids) onReorder?.(next)
  }

  const menuItems = (id: string): TabMenuItem[] => {
    const index = ids.indexOf(id)
    const others = ids.filter((other) => other !== id)
    const right = ids.slice(index + 1)
    return [
      {
        label: t('tabs.rename'),
        run: () => {
          setEditing(id)
        },
      },
      { label: t('tabs.duplicate'), run: () => onDuplicate?.(id) },
      {
        label: t('tabs.moveLeft'),
        run: () => {
          move(id, index - 1)
        },
        disabled: index === 0,
      },
      {
        label: t('tabs.moveRight'),
        run: () => {
          move(id, index + 1)
        },
        disabled: index === ids.length - 1,
      },
      {
        label: t('tabs.close'),
        run: () => {
          onClose(id)
        },
      },
      {
        label: t('tabs.closeOthers'),
        run: () => onCloseMany?.(others),
        disabled: others.length === 0,
      },
      {
        label: t('tabs.closeRight'),
        run: () => onCloseMany?.(right),
        disabled: right.length === 0,
      },
    ]
  }
  const menuTab = tabs.find((tab) => tab.id === menu?.id)

  return (
    <div className="h-12 flex-shrink-0 bg-[var(--color-surface)] border-b border-[var(--color-border)] flex items-stretch overflow-x-auto">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="px-3 flex-shrink-0 text-xs text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)] transition-colors"
          style={{ borderRight: '1px solid var(--color-border)' }}
        >
          {t('dashboard.back')}
        </button>
      )}
      <div role="tablist" aria-label={t('tabs.list')} className="flex items-stretch">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            role="tab"
            aria-selected={activeId === tab.id}
            tabIndex={activeId === tab.id ? 0 : -1}
            className="flex items-center gap-1.5 px-4 cursor-pointer relative transition-colors flex-shrink-0"
            style={{
              color: activeId === tab.id ? 'var(--color-text)' : 'var(--color-text-dim)',
              background: activeId === tab.id ? 'var(--color-surface-2)' : 'transparent',
            }}
            // A click on the tab already shown renames it, so a double click renames any tab
            onClick={() => {
              if (activeId === tab.id) setEditing(tab.id)
              else onSelect(tab.id)
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              const box = e.currentTarget.getBoundingClientRect()
              // The keyboard menu key reports no pointer position
              setMenu({ id: tab.id, x: e.clientX || box.left, y: e.clientY || box.bottom })
            }}
            draggable={editing !== tab.id}
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', tab.name)
              setDragged(tab.id)
            }}
            onDragOver={(e) => {
              if (dragged) e.preventDefault()
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (dragged) move(dragged, ids.indexOf(tab.id))
            }}
            onDragEnd={() => {
              setDragged(null)
            }}
            title={`${tab.name}\n${t('tabs.hint')}`}
            onKeyDown={(e) => {
              // Arrows move the focus; Enter chooses, as choosing connects a terminal
              const next = neighbourTab(e.key, ids.indexOf(tab.id), ids.length)
              if (next !== undefined) {
                e.preventDefault()
                const tabs =
                  e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role=tab]')
                tabs?.[next]?.focus()
              }
              if (e.key === 'F2') {
                e.preventDefault()
                setEditing(tab.id)
              }
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect(tab.id)
              }
            }}
            onMouseEnter={(e) => {
              if (activeId !== tab.id) {
                e.currentTarget.style.background = 'var(--color-selection-hover)'
              }
            }}
            onMouseLeave={(e) => {
              if (activeId !== tab.id) {
                e.currentTarget.style.background = 'transparent'
              }
            }}
          >
            {/* Active indicator */}
            {(activeId === tab.id || tab.color) && (
              // A border, not a background: forced colors remove backgrounds
              <span
                className="absolute bottom-0 left-0 right-0"
                style={{
                  borderBottom: `${activeId === tab.id ? '3px' : '2px'} solid ${
                    tab.color ? TAB_COLORS[tab.color] : 'var(--color-accent)'
                  }`,
                }}
              />
            )}

            {/* Tool dot */}
            <span
              className="w-1.5 h-1.5 rounded-full flex-shrink-0"
              style={{ background: getToolColor(tab.tool) }}
            />

            {/* Tab name */}
            {editing === tab.id ? (
              <TabNameInput
                initial={tab.name}
                label={t('session.renamePrompt')}
                onDone={(name) => {
                  setEditing(null)
                  if (name !== undefined) onRename?.(tab.id, name)
                }}
              />
            ) : (
              <span className="text-xs font-mono whitespace-nowrap">{tab.name}</span>
            )}

            {tab.agent && <AgentBadge state={tab.agent} />}

            {/* Close button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onClose(tab.id)
              }}
              className="w-6 h-6 pointer-coarse:w-10 pointer-coarse:h-10 flex items-center justify-center rounded-full opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--color-surface-3)]"
              style={{ color: 'var(--color-text-muted)' }}
              aria-label={`Close ${tab.name}`}
            >
              <svg
                width="10"
                height="10"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
        ))}
      </div>

      {/* Add tab button */}
      <button
        type="button"
        onClick={onAdd}
        className="w-10 flex items-center justify-center flex-shrink-0 text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)] transition-colors"
        title={t('session.new')}
        aria-label={t('session.new')}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 3v10M3 8h10" />
        </svg>
      </button>

      {/* Spacer */}
      <span className="flex-1" />

      {/* Right actions */}
      <div className="sticky right-0 z-30 flex flex-shrink-0 items-center gap-1 px-2 bg-[var(--color-surface)]">
        {actions}
      </div>

      {menu && menuTab && (
        <TabMenu
          x={menu.x}
          y={menu.y}
          items={menuItems(menu.id)}
          color={menuTab.color ?? null}
          onColor={(color) => onColor?.(menu.id, color)}
          onClose={closeMenu}
        />
      )}
    </div>
  )
}
