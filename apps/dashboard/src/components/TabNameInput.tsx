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

import { useEffect, useRef } from 'react'
import { isComposing } from '../lib/ime'

interface TabNameInputProps {
  initial: string
  label: string
  /** A new name, or nothing when the edit was cancelled or changed nothing. */
  onDone: (name?: string) => void
}

export function TabNameInput({ initial, label, onDone }: TabNameInputProps) {
  const done = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  // The user just asked to type here
  useEffect(() => {
    input.current?.select()
    input.current?.focus()
  }, [])
  const finish = (value?: string) => {
    if (done.current) return
    done.current = true
    const name = value?.trim()
    onDone(name === undefined || name === initial ? undefined : name)
  }
  return (
    <input
      aria-label={label}
      defaultValue={initial}
      maxLength={100}
      size={Math.max(initial.length, 12)}
      ref={input}
      onClick={(event) => {
        event.stopPropagation()
      }}
      onKeyDown={(event) => {
        // The tab itself reacts to Enter and Space
        event.stopPropagation()
        if (isComposing(event)) return
        const back = event.key === 'Enter' || event.key === 'Escape'
        if (!back) return
        finish(event.key === 'Enter' ? event.currentTarget.value : undefined)
        document.querySelector<HTMLElement>('.xterm-helper-textarea')?.focus()
      }}
      onBlur={(event) => {
        finish(event.target.value)
      }}
      className="text-xs font-mono bg-[var(--color-bg)] text-[var(--color-text)] border border-[var(--color-accent)] rounded px-1 outline-none"
    />
  )
}
