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
import { besideId, neighbourId } from '../src/lib/split'

describe('split view', () => {
  it('never shows a terminal twice or a closed one', () => {
    expect(besideId('b', 'a', ['a', 'b'])).toBe('b')
    expect(besideId('a', 'a', ['a', 'b'])).toBeNull()
    expect(besideId('c', 'a', ['a', 'b'])).toBeNull()
  })

  it('takes a neighbour', () => {
    expect(neighbourId('a', ['a', 'b', 'c'])).toBe('b')
    expect(neighbourId('c', ['a', 'b', 'c'])).toBe('b')
    expect(neighbourId('a', ['a'])).toBeNull()
  })
})
