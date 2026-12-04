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
import type { NavItem } from '../components/Sidebar'

const SECTIONS: NavItem[] = [
  'sessions',
  'tasks',
  'workspaces',
  'recordings',
  'templates',
  'snippets',
  'env-vars',
  'webhooks',
  'logs',
  'admin',
]

export interface Location {
  section: NavItem
  /** The terminal that takes the screen, over the section. */
  terminal: string | null
}

export function readLocation(hash: string): Location {
  const path = hash.replace(/^#\/?/, '')
  const terminal = /^t\/([\w-]+)$/.exec(path)?.[1]
  if (terminal !== undefined) return { section: 'sessions', terminal }
  // The former address of the audit log
  if (path === 'admin/audit') return { section: 'logs', terminal: null }
  return { section: SECTIONS.find((section) => section === path) ?? 'sessions', terminal: null }
}

export const writeLocation = ({ section, terminal }: Location) =>
  terminal === null ? `#/${section}` : `#/t/${terminal}`

/** Keeps the address and the page in step: reload returns here, "back" goes where one came from. */
export function useLocationSync(current: Location, show: (location: Location) => void) {
  const wanted = writeLocation(current)
  const apply = useRef(show)
  apply.current = show
  const first = useRef(true)
  useEffect(() => {
    if (window.location.hash !== wanted) {
      // The page that was opened is no step of its own
      window.history[first.current ? 'replaceState' : 'pushState'](null, '', wanted)
    }
    first.current = false
  }, [wanted])
  useEffect(() => {
    const follow = () => {
      apply.current(readLocation(window.location.hash))
    }
    window.addEventListener('popstate', follow)
    window.addEventListener('hashchange', follow)
    return () => {
      window.removeEventListener('popstate', follow)
      window.removeEventListener('hashchange', follow)
    }
  }, [])
}
