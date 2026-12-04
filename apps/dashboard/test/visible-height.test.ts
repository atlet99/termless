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

import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { coveredHeight, useVisibleHeight } from '../src/lib/visible-height'

describe('coveredHeight', () => {
  it('reports the room above a keyboard', () => {
    expect(coveredHeight({ height: 430.4, scale: 1 }, 800)).toBe(430)
  })

  it('ignores the browser bar and zooming', () => {
    expect(coveredHeight({ height: 740, scale: 1 }, 800)).toBeUndefined()
    expect(coveredHeight({ height: 400, scale: 2 }, 800)).toBeUndefined()
  })
})

describe('useVisibleHeight', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('follows the keyboard opening and closing', () => {
    const view = Object.assign(new EventTarget(), { height: 800, scale: 1 })
    vi.stubGlobal('visualViewport', view)
    vi.stubGlobal('scrollTo', vi.fn())
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800)
    const { result } = renderHook(() => useVisibleHeight())

    act(() => {
      view.height = 400
      view.dispatchEvent(new Event('resize'))
    })
    expect(result.current).toBe(400)

    act(() => {
      view.height = 800
      view.dispatchEvent(new Event('resize'))
    })
    expect(result.current).toBeUndefined()
  })
})
