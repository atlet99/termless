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
import { keySequence } from '../src/lib/key-sequence'

describe('keySequence', () => {
  it('sends what a keyboard would', () => {
    expect(keySequence('interrupt', false)).toBe('\u0003')
    expect(keySequence('shiftTab', false)).toBe('\u001B[Z')
    expect(keySequence('up', false)).toBe('\u001B[A')
    expect(keySequence('left', true)).toBe('\u001BOD')
  })
})
