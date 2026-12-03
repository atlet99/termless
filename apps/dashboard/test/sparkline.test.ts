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
  it('spreads the series over the box', () => {
    expect(sparklinePoints([0, 10], 40)).toBe('0.0,38.0 100.0,2.0')
    expect(sparklinePoints([5, 5, 5], 40)).toBe('0.0,20.0 50.0,20.0 100.0,20.0')
    expect(sparklinePoints([1], 40)).toBe('')
  })
})
