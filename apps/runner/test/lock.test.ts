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

import { describe, expect, it } from 'vitest'

import { serialized } from '../src/lock.js'

describe('serialized', () => {
  it('never overlaps tasks of one key and survives a failure', async () => {
    const events: string[] = []
    const task =
      (name: string, fail = false) =>
      async () => {
        events.push(`start ${name}`)
        await new Promise((resolve) => setTimeout(resolve, 5))
        events.push(`end ${name}`)
        if (fail) throw new Error(name)
        return name
      }
    const first = serialized('u1', task('a', true))
    const second = serialized('u1', task('b'))
    const other = serialized('u2', task('c'))
    await expect(first).rejects.toThrow('a')
    await expect(second).resolves.toBe('b')
    await other
    expect(events.indexOf('start b')).toBeGreaterThan(events.indexOf('end a'))
    expect(events.indexOf('start c')).toBeLessThan(events.indexOf('end a'))
  })
})
