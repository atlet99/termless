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

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import en from '../src/i18n/locales/en.json'

const files = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name)
    return entry.isDirectory() ? files(full) : [full]
  })

// The locale check compares languages with each other: this one catches a key missing in both
describe('translations', () => {
  it('has every key the components ask for', () => {
    const asked = files(path.join(import.meta.dirname, '../src'))
      .filter((file) => file.endsWith('.tsx'))
      .flatMap((file) => [
        ...readFileSync(file, 'utf8').matchAll(/\bt\('([a-zA-Z]+(?:\.[a-zA-Z]+)+)'/g),
      ])
      .map((match) => match[1] ?? '')
    const missing = asked.filter((key) => {
      let node: unknown = en
      for (const part of key.split('.'))
        node = (node as Record<string, unknown> | undefined)?.[part]
      return typeof node !== 'string' && !(`${key.split('.').at(-1)}_other` in (en as object))
    })
    expect(missing).toEqual([])
  })
})
