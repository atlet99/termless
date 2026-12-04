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

import { useEffect, useState } from 'react'

// A smaller difference is the browser's own bar coming and going, which `dvh` already follows
const KEYBOARD_MIN = 100

/** The height left above an on-screen keyboard that covers the page, otherwise nothing. */
export function coveredHeight(
  view: { height: number; scale: number },
  pageHeight: number,
): number | undefined {
  // Zoomed in, the visible part is small for another reason
  if (view.scale > 1.01 || pageHeight - view.height < KEYBOARD_MIN) return undefined
  return Math.round(view.height)
}

/** iOS lays the keyboard over the page without resizing it: follow what stays visible. */
export function useVisibleHeight(): number | undefined {
  const [height, setHeight] = useState<number>()

  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const measure = () => {
      const next = coveredHeight(view, document.documentElement.clientHeight)
      setHeight(next)
      // Safari has scrolled the page to reach the focused field: the shorter page needs no scroll
      if (next) window.scrollTo(0, 0)
    }
    view.addEventListener('resize', measure)
    return () => {
      view.removeEventListener('resize', measure)
    }
  }, [])

  return height
}
