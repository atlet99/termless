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

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useDrawerFocus } from '../src/lib/drawer-focus'

function Page({ open }: { open: boolean }) {
  const drawer = useDrawerFocus(open)
  return (
    <>
      <button type="button">menu</button>
      <div ref={drawer}>
        <button type="button">inside</button>
      </div>
    </>
  )
}

describe('useDrawerFocus', () => {
  it('takes the keyboard in and gives it back', () => {
    const { rerender } = render(<Page open={false} />)
    screen.getByText('menu').focus()
    rerender(<Page open={true} />)
    expect(screen.getByText('inside')).toHaveFocus()
    rerender(<Page open={false} />)
    expect(screen.getByText('menu')).toHaveFocus()
  })
})
