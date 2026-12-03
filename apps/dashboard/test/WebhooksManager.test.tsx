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
import { WebhooksManager } from '../src/components/WebhooksManager'
import { api } from '../src/lib/api'

describe('WebhooksManager', () => {
  it('marks failing webhooks and shows the secret of a new one', async () => {
    vi.spyOn(api, 'get').mockResolvedValue([
      { id: 'w1', url: 'https://old.test', events: ['auth.login'], failing: true },
    ])
    const post = vi.spyOn(api, 'post').mockResolvedValue({ secret: 'shown-once' })
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <WebhooksManager />
      </QueryClientProvider>,
    )
    expect(await screen.findByText(/failing/i)).toBeInTheDocument()
    await user.type(screen.getByLabelText('URL'), 'https://new.test')
    await user.click(screen.getByLabelText('session.created'))
    await user.click(screen.getByRole('button', { name: /add/i }))
    expect(await screen.findByDisplayValue('shown-once')).toBeInTheDocument()
    expect(post).toHaveBeenCalledWith('/api/v1/webhooks', {
      url: 'https://new.test',
      events: ['session.created'],
    })
  })
})
