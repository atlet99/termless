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
import { SessionActions } from '../src/components/SessionActions'

describe('SessionActions', () => {
  it('toggles recording and opens the share dialog', async () => {
    const onToggleRecording = vi.fn()
    const user = userEvent.setup()
    render(
      <SessionActions sessionId="s1" recording={false} onToggleRecording={onToggleRecording} />,
    )
    await user.click(screen.getByLabelText('Record session'))
    expect(onToggleRecording).toHaveBeenCalledTimes(1)
    await user.click(screen.getByLabelText('Share session'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
