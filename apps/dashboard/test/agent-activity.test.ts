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
import { newAlerts, type Activity } from '../src/lib/agent-activity'

const at = (id: string, state: Activity['state'], since: number) => ({ id, state, since })

describe('newAlerts', () => {
  it('reports only what changed into waiting or done', () => {
    expect(newAlerts(undefined, [at('a', 'done', 1)])).toEqual([])
    const before = [at('a', 'working', 1), at('b', 'done', 1)]
    const after = [at('a', 'waiting', 2), at('b', 'done', 1), at('c', 'working', 2)]
    expect(newAlerts(before, after)).toEqual([at('a', 'waiting', 2)])
    // Finished again between two answers
    expect(newAlerts(before, [at('b', 'done', 9)])).toEqual([at('b', 'done', 9)])
  })
})
