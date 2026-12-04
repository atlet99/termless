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

const KEY = 'termless_theme'

export function savedDark(): boolean {
  return localStorage.getItem(KEY) !== 'light'
}

export function applyTheme(dark: boolean) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  // The browser's own bar around the page takes the colour of the top bar
  document
    .querySelector('meta[name=theme-color]')
    ?.setAttribute('content', dark ? '#13141f' : '#ffffff')
}

/** The theme of the interface; terminals keep the theme chosen in the settings. */
export function useTheme(): [boolean, () => void] {
  const [dark, setDark] = useState(savedDark)
  useEffect(() => {
    applyTheme(dark)
    localStorage.setItem(KEY, dark ? 'dark' : 'light')
  }, [dark])
  return [
    dark,
    () => {
      setDark((value) => !value)
    },
  ]
}
