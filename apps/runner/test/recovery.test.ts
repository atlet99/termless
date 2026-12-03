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

import { sessionCommand } from '../src/recovery.js'

const ID = '52285136-ab59-4957-beca-466371d706ae'

describe('session command', () => {
  it('ties a Claude Code conversation to its terminal', () => {
    const command = sessionCommand('CLAUDE', `termless-${ID}`)
    expect(command.at(-1)).toBe(ID)
    expect(command[2]).toContain('claude --resume "$1"')
    expect(sessionCommand('CLAUDE', 'old-name')).toEqual(['bash', '-lc', 'claude; exec bash -l'])
  })

  it('passes names as arguments, never as script text', () => {
    const command = sessionCommand('BASH', `termless-${ID}`)
    expect(command.at(-1)).toBe(`termless-${ID}`)
    expect(command[2]).not.toContain(ID)
  })
})
