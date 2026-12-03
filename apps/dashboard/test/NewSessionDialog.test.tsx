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
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NewSessionDialog } from '../src/components/NewSessionDialog'

beforeAll(() => {
  // jsdom has no modal dialogs
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true
  }
})

const show = (onCreate: () => void) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NewSessionDialog onClose={vi.fn()} onCreate={onCreate} />
    </QueryClientProvider>,
  )

describe('NewSessionDialog', () => {
  it('offers bash first and passes the chosen tool and name', async () => {
    const onCreate = vi.fn()
    show(onCreate)
    expect(screen.getByRole('radio', { name: 'Bash' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Claude Code' }))
    await userEvent.type(screen.getByRole('textbox', { name: /name/i }), '  deploy ')
    await userEvent.click(screen.getByRole('button', { name: /create/i }))
    expect(onCreate).toHaveBeenCalledWith('CLAUDE', 'deploy')
  })

  it('clones a repository into a folder named after it', async () => {
    const onCreate = vi.fn()
    show(onCreate)
    await userEvent.selectOptions(screen.getByRole('combobox'), ':clone')
    await userEvent.type(
      screen.getByRole('textbox', { name: /git url/i }),
      'https://github.com/acme/tool.git',
    )
    await userEvent.click(screen.getByRole('button', { name: /create/i }))
    expect(onCreate).toHaveBeenCalledWith('BASH', undefined, {
      clone: 'https://github.com/acme/tool.git',
      folder: 'tool',
    })
  })
})
