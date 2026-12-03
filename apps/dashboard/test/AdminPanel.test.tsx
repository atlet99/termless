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

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AdminPanel } from '../src/components/AdminPanel'
import { api } from '../src/lib/api'

describe('AdminPanel', () => {
  it('changes roles with PUT and deletes only after confirmation', async () => {
    vi.spyOn(api, 'get').mockResolvedValue([
      { id: 'u2', email: 'dev@example.com', role: 'DEVELOPER', createdAt: '2026-01-01' },
    ])
    const put = vi.spyOn(api, 'put').mockResolvedValue({})
    const remove = vi.spyOn(api, 'delete').mockResolvedValue({})
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminPanel />
      </QueryClientProvider>,
    )
    await user.selectOptions(await screen.findByRole('combobox'), 'OPERATOR')
    expect(put).toHaveBeenCalledWith('/api/v1/admin/users/u2/role', { role: 'OPERATOR' })
    await user.click(screen.getByRole('button', { name: /delete/i }))
    expect(remove).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: /delete/i }))
    expect(remove).toHaveBeenCalledWith('/api/v1/admin/users/u2')
  })
})
