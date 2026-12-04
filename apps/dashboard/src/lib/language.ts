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

/** The chosen language, else the browser's, as far as the interface speaks it. */
export function startLanguage(saved: string | null, preferred: readonly string[]): 'en' | 'ru' {
  if (saved === 'en' || saved === 'ru') return saved
  const first = preferred.find((tag) => /^(?:en|ru)(?:-|$)/.test(tag))
  return first?.startsWith('ru') ? 'ru' : 'en'
}
