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

import { parseTool, workspaceNameFromUrl } from '../src/input.js'

describe('CLI input', () => {
  it('maps tool answers to what the API accepts', () => {
    expect(parseTool('claude')).toBe('CLAUDE')
    expect(parseTool('')).toBe('BASH')
    expect(parseTool('zsh')).toBeUndefined()
  })

  it.each([
    ['https://github.com/xtermjs/xterm.js.git', 'xterm-js'],
    ['git@github.com:org/api_v2.git', 'api_v2'],
    ['https://example.com/repo/', 'repo'],
  ])('derives a workspace name from %s', (url, name) => {
    expect(workspaceNameFromUrl(url)).toBe(name)
  })
})
