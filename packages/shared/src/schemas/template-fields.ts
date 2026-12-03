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

const SEGMENT = /^[\w-][\w.-]*$/
const ENV_NAME = /^[A-Z_a-z]\w*$/

/** A directory below the user's home: no absolute paths, no "..", no hidden segments. */
export const isHomeDirectory = (path: string): boolean =>
  path === '' || (path.length <= 200 && path.split('/').every((part) => SEGMENT.test(part)))

/** Parses "KEY=VALUE, KEY=VALUE"; undefined when an entry is malformed. */
// shortcut: values cannot contain commas; use a list of pairs if that is ever needed
export function parseEnvList(text: string): Record<string, string> | undefined {
  const entries: [string, string][] = []
  for (const item of text.split(',')) {
    if (item.trim() === '') continue
    const [name = '', ...value] = item.trim().split('=')
    if (value.length === 0 || !ENV_NAME.test(name)) return
    entries.push([name, value.join('=')])
  }
  return Object.fromEntries(entries)
}
