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

import { useEffect } from 'react'

export function pageTitle(shown: string, waiting: number): string {
  const count = waiting > 0 ? `(${String(waiting)}) ` : ''
  return `${count}${shown} · Termless`
}

/** Names the browser tab after the page; the number counts terminals that wait for an answer. */
export function usePageTitle(shown: string, waiting: number) {
  useEffect(() => {
    document.title = pageTitle(shown, waiting)
    return () => {
      document.title = 'Termless'
    }
  }, [shown, waiting])
}
