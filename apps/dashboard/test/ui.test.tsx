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
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DeleteButton } from '../src/components/ui'

describe('DeleteButton', () => {
  it('deletes only after a yes', async () => {
    const onDelete = vi.fn()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<DeleteButton name="thing" onDelete={onDelete} />)
    const button = screen.getByRole('button')
    await userEvent.click(button)
    expect(onDelete).not.toHaveBeenCalled()
    await userEvent.click(button)
    expect(onDelete).toHaveBeenCalledTimes(1)
    confirm.mockRestore()
  })
})
