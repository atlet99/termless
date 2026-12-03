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
import { sparklinePoints } from '../src/lib/sparkline'

describe('sparklinePoints', () => {
  it('draws from zero against a fixed ceiling', () => {
    expect(sparklinePoints([0, 100], 42)).toBe('0.0,41.0 100.0,1.0')
    expect(sparklinePoints([5, 5], 42)).toBe('0.0,39.0 100.0,39.0')
    // More than one busy core raises the ceiling
    expect(sparklinePoints([0, 200], 42)).toBe('0.0,41.0 100.0,1.0')
    expect(sparklinePoints([1], 42)).toBe('')
  })
})
