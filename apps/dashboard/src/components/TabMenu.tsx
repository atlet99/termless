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

import { TAB_COLORS, type TabColor } from '../lib/tab-order'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

export interface TabMenuItem {
  label: string
  run: () => void
  disabled?: boolean
}

interface TabMenuProps {
  x: number
  y: number
  items: TabMenuItem[]
  color: TabColor | null
  onColor: (color: TabColor | null) => void
  onClose: () => void
}

/** The context menu of a tab: arrows move, Escape or a click elsewhere closes. */
export function TabMenu({ x, y, items, color, onColor, onClose }: TabMenuProps) {
  const { t } = useTranslation()
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    menu.current?.querySelector<HTMLButtonElement>('button:enabled')?.focus()
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) onClose()
    }
    window.addEventListener('pointerdown', outside, true)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
    }
  }, [onClose])

  const step = (direction: 1 | -1) => {
    const buttons = [...(menu.current?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? [])]
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    buttons[(current + direction + buttons.length) % buttons.length]?.focus()
  }

  const choose = (run: () => void) => () => {
    onClose()
    run()
  }

  return (
    <div
      ref={menu}
      role="menu"
      tabIndex={-1}
      className="fixed z-50 min-w-52 py-1 rounded-lg shadow-xl bg-[var(--color-surface-2)] border border-[var(--color-border)]"
      style={{
        left: Math.min(x, window.innerWidth - 220),
        top: Math.min(y, window.innerHeight - 280),
      }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') onClose()
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') step(1)
        if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') step(-1)
        if (event.key.startsWith('Arrow')) event.preventDefault()
      }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onClick={choose(item.run)}
          className="block w-full text-left px-3 py-1.5 text-xs text-[var(--color-text)] hover:bg-[var(--color-selection-hover)] focus:bg-[var(--color-selection-hover)] outline-none disabled:opacity-40"
        >
          {item.label}
        </button>
      ))}
      <div className="flex gap-1.5 px-3 pt-2 pb-1 mt-1 border-t border-[var(--color-border)]">
        {[null, ...(Object.keys(TAB_COLORS) as TabColor[])].map((option) => (
          <button
            key={option ?? 'none'}
            type="button"
            role="menuitemradio"
            aria-checked={color === option}
            aria-label={t(`tabs.colors.${option ?? 'none'}`)}
            title={t(`tabs.colors.${option ?? 'none'}`)}
            onClick={choose(() => {
              onColor(option)
            })}
            className="w-5 h-5 rounded-full border border-[var(--color-border)] aria-checked:ring-2 aria-checked:ring-[var(--color-accent)] focus-visible:ring-2 focus-visible:ring-[var(--color-text)] outline-none text-[0.625rem] text-[var(--color-text-dim)]"
            style={{ background: option ? TAB_COLORS[option] : 'transparent' }}
          >
            {option ? '' : '∅'}
          </button>
        ))}
      </div>
    </div>
  )
}
