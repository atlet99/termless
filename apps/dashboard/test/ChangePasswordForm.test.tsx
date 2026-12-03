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
import { ChangePasswordForm } from '../src/components/ChangePasswordForm'
import { api } from '../src/lib/api'

describe('ChangePasswordForm', () => {
  it('offers password managers the right fields and sends only a long enough password', async () => {
    const change = vi.spyOn(api, 'changePassword').mockResolvedValue({
      user: { id: 'u', email: 'a@example.com', displayName: null, role: 'ADMIN' },
    })
    const { container } = render(<ChangePasswordForm />)
    const [current, next] = ['current-password', 'new-password'].map((name) =>
      container.querySelector<HTMLInputElement>(`input[autocomplete="${name}"]`),
    )
    if (!current || !next) throw new Error('fields missing')
    await userEvent.type(current, 'default-password')
    await userEvent.type(next, 'short')
    await userEvent.tab()
    expect(next).toHaveAttribute('aria-invalid', 'true')
    await userEvent.type(next, '-but-now-long')
    await userEvent.click(screen.getByRole('button'))
    expect(change).toHaveBeenCalledWith('default-password', 'short-but-now-long')
  })
})
