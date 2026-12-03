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

import { parseActivity } from '../src/activity.js'

describe('agent activity', () => {
  it('reads the states and ignores everything else', () => {
    const output = 'a working 100\nb \nc waiting 200\nd rm -rf\ne done soon\n'
    expect(parseActivity(output)).toEqual([
      { name: 'a', state: 'working', since: 100 },
      { name: 'c', state: 'waiting', since: 200 },
    ])
    expect(parseActivity('')).toEqual([])
  })
})
