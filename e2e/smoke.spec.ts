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

import { createHmac } from 'node:crypto'

import { expect, test } from '@playwright/test'

/** RFC 6238 code for the base32 secret shown at enrolment. */
function oneTimeCode(secret: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeUInt32BE(Math.floor(Date.now() / 30_000), 4)
  const hash = createHmac('sha1', key).update(counter).digest()
  const offset = hash.readUInt8(19) & 15
  return String((hash.readUInt32BE(offset) & 0x7f_ff_ff_ff) % 1_000_000).padStart(6, '0')
}

test('administrator replaces the password, enables 2FA, uses a terminal and every section', async ({
  page,
}) => {
  const failures: string[] = []
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 500) failures.push(`${response.status()} ${response.url()}`)
  })

  await page.goto('/')
  // Enough to be added to a phone's home screen
  const manifest = await page.request.get('/manifest.json')
  expect(manifest.headers()['content-type']).toContain('json')
  for (const icon of ((await manifest.json()) as { icons: { src: string }[] }).icons)
    expect((await page.request.get(icon.src)).headers()['content-type']).toBe('image/png')
  const email = process.env.E2E_EMAIL ?? 'admin@example.com'
  const newPassword = 'e2e-replaced-password'
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(process.env.E2E_PASSWORD ?? '')
  await page.getByRole('button', { name: 'Sign in' }).click()

  // The default password has to be replaced before anything else
  // The sign-in page has a current-password field too: wait for the next page
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible()
  await page.locator('input[autocomplete=current-password]').fill(process.env.E2E_PASSWORD ?? '')
  await page.locator('input[autocomplete=new-password]').fill(newPassword)
  await page.getByRole('button', { name: 'Change password' }).click()

  const bash = page.getByRole('button', { name: '+ Bash', exact: true })
  await expect(bash).toBeVisible()

  // Two-factor authentication is switched on by choice, and a backup code replaces the phone
  const replaced = newPassword
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByText('Two-factor authentication').click()
  await page.getByLabel('Current password').first().fill(replaced)
  await page.getByRole('button', { name: 'Set up' }).click()
  const secret = await page.locator('code').innerText()
  await page.getByLabel('Authenticator code').fill(oneTimeCode(secret))
  await page.getByRole('button', { name: 'Enable' }).click()
  // Reading all of them does not wait by itself
  await expect(page.getByRole('list', { name: 'Backup codes' }).locator('li').first()).toBeVisible()
  const [backup = '', secondCode = ''] = await page
    .getByRole('list', { name: 'Backup codes' })
    .locator('li')
    .allInnerTexts()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Logout' }).click()
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(replaced)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByLabel('Authenticator or backup code').fill(backup)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(bash).toBeVisible()

  // The terminal draws on a canvas: its output is read from the WebSocket
  let output = ''
  page.on('websocket', (socket) => {
    socket.on('framereceived', ({ payload }) => {
      output += payload.toString()
    })
  })
  await bash.click()
  await expect.poll(() => output).toContain('$')
  // The address names the terminal: a reload returns to it
  await expect(page).toHaveURL(/#\/t\//)
  // The stream's own greeting is not a notification
  await expect(page.getByText('{}', { exact: true })).toHaveCount(0)
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused()
  await page.locator('.xterm').click()
  await page.keyboard.type('ps --version >/dev/null && claude --version && echo e2e-$((6*7))\n')
  await expect.poll(() => output).toContain('e2e-42')
  // What a developer expects to find in a terminal
  await page.keyboard.type(
    'for t in git ssh gh rg fd bat eza dust delta jq yq uv python3 pnpm gcc make; do command -v $t >/dev/null || echo "no $t"; done; echo tools-$((1+2))\n',
  )
  await expect.poll(() => output).toContain('tools-3')
  expect(output).not.toMatch(/\nno [a-z]/)
  await expect.poll(() => output).toContain('e2e-42')

  // What Claude Code's hooks report reaches the tab; here the shell plays the agent
  await page.keyboard.type('termless-status waiting\n')
  const waiting = page.getByRole('tab').getByRole('img', { name: 'Waiting for your answer' })
  await expect(waiting).toBeVisible()
  await expect(page).toHaveTitle(/^\(1\) /)
  await page.keyboard.type('termless-status clear\n')
  await expect(waiting).toHaveCount(0)

  // Searching the output counts what it finds
  await page.keyboard.press('Control+Shift+F')
  await page.getByPlaceholder('Search...').fill('e2e-42')
  await expect(page.getByText(/^\d+\/\d+$/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused()

  // "+" asks what to run instead of assuming a tool
  await page.getByRole('button', { name: 'New session' }).first().click()
  await expect(page.getByRole('radio', { name: 'Bash' })).toBeChecked()
  await page.getByRole('dialog').getByRole('textbox').fill('second shell')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  const second = page.getByRole('tab', { name: /second shell/ })
  await expect(second).toBeVisible()

  // A click on the shown tab renames it; colour and order survive a reload of the list
  await second.click()
  await page.getByRole('textbox', { name: 'Name of the terminal' }).fill('renamed shell')
  await page.keyboard.press('Enter')
  const renamed = page.getByRole('tab', { name: /renamed shell/ })
  await expect(renamed).toBeVisible()
  await renamed.click({ button: 'right' })
  await page.getByRole('menuitemradio', { name: 'Green' }).click()
  await renamed.click({ button: 'right' })
  const saved = page.waitForResponse((response) => response.url().endsWith('/sessions/order'))
  await page.getByRole('menuitem', { name: 'Move left' }).click()
  expect((await saved).ok()).toBe(true)
  await expect(page.getByRole('tab').first()).toHaveAccessibleName(/renamed shell/)

  // Ctrl+K belongs to the shell here, not to the command palette
  output = ''
  await page.locator('.xterm').click()
  await page.keyboard.type('echo keys-$((6*7))')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+k')
  await page.keyboard.type('echo prefix-$((1+1))')
  await page.keyboard.press('Control+b')
  await page.keyboard.press('Control+e')
  await page.keyboard.press('Enter')
  await expect.poll(() => output).toContain('prefix-2')
  await expect(page.getByPlaceholder(/command/i)).toHaveCount(0)
  // With Shift it opens the palette over the terminal, and closing it gives the keyboard back
  await page.keyboard.press('Control+Shift+K')
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused()

  // A terminal can start in a new folder, which is offered afterwards
  await page.getByRole('button', { name: 'New session' }).first().click()
  await page.getByRole('dialog').getByRole('combobox').selectOption(':create')
  await page.getByRole('textbox', { name: 'Folder name' }).fill('e2e-project')
  output = ''
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect.poll(() => output).toContain('e2e-project')
  page.once('dialog', (dialog) => void dialog.accept())
  await page
    .getByRole('button', { name: /^Close bash/ })
    .last()
    .click()
  await expect(page.getByRole('tab')).toHaveCount(2)
  await page.getByRole('button', { name: 'New session' }).first().click()
  await expect(page.getByRole('option', { name: '~/e2e-project' })).toBeAttached()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await renamed.click()

  // Arrows reach the other tabs, and Enter chooses one
  const chosen = page.getByRole('tab', { selected: true })
  const before = await chosen.getAttribute('title')
  await chosen.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(chosen).not.toHaveAttribute('title', before ?? '')
  await renamed.click()

  // Two terminals side by side; the second side closes without ending its terminal
  await page.getByRole('button', { name: 'Two terminals side by side' }).click()
  await expect(page.locator('.xterm')).toHaveCount(2)
  await page.getByRole('button', { name: 'Close the second side' }).click()
  await expect(page.locator('.xterm')).toHaveCount(1)
  await expect(page.getByRole('tab')).toHaveCount(2)

  // The share dialog lies over the terminal
  await page.getByRole('button', { name: 'Share session' }).click()
  await page.getByRole('button', { name: 'View link (read-only)' }).click()
  const share = page.getByRole('dialog', { name: 'Share session' })
  const link = await share.getByRole('textbox').inputValue()
  // Somebody without an account watches, and is told when the link is taken back
  const guest = await page.context().browser()?.newContext()
  const viewer = await guest?.newPage()
  if (!viewer) throw new Error('no second browser')
  await viewer.goto(link)
  await expect(viewer.getByText('Read-Only')).toBeVisible()
  await share.getByRole('button', { name: 'Revoke all links' }).click()
  await expect(page.getByText('Links revoked')).toBeVisible()
  await viewer.reload()
  await expect(viewer.getByText('This link has expired or was revoked.')).toBeVisible()
  await guest?.close()
  await share.getByRole('button', { name: 'Close' }).click()

  // Closing the active tab asks, ends that terminal and shows its neighbour
  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByRole('button', { name: 'Close renamed shell' }).click()
  await expect(renamed).toHaveCount(0)
  await expect(page.locator('.xterm')).toBeVisible()

  await page.getByRole('button', { name: /Back/ }).click()
  // The browser's back button returns from a section to the one before
  await page.getByRole('button', { name: 'Tasks', exact: true }).click()
  await page.getByRole('button', { name: 'Snippets', exact: true }).click()
  await page.goBack()
  await expect(page).toHaveURL(/#\/tasks$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible()
  await page.getByRole('button', { name: 'Sessions', exact: true }).click()
  // "Terminal" returns to the terminal used last
  await page.getByRole('button', { name: 'Terminal', exact: true }).click()
  await expect(page.locator('.xterm')).toBeVisible()
  await page.getByRole('button', { name: /Back/ }).click()
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  for (const section of [
    'Workspaces',
    'Templates',
    'Recordings',
    'Env Vars',
    'Snippets',
    'Webhooks',
    'Logs',
    'Admin',
  ]) {
    await page.getByRole('button', { name: section, exact: true }).click()
    await page.waitForLoadState('domcontentloaded')
  }
  await expect(page.getByText('admin@example.com').first()).toBeVisible()

  // A queued task runs unattended and keeps what the agent answered; nobody signed in here
  await page.getByRole('button', { name: 'Tasks', exact: true }).click()
  await page.getByRole('textbox', { name: 'What should be done?' }).fill('say hello')
  await page.getByRole('button', { name: 'Queue the task' }).click()
  await expect(page.getByText('Failed', { exact: true })).toBeVisible({ timeout: 90_000 })
  await page.getByRole('button', { name: 'say hello' }).click()
  await expect(page.getByText(/log ?in/i).first()).toBeVisible()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByText('Continuing: say hello')).toBeVisible()
  await page.getByRole('button', { name: 'Use again' }).click()
  await expect(page.getByText('Continuing: say hello')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'What should be done?' })).toHaveValue('say hello')

  // The environment can be replaced; the terminals come back in the new container
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  page.once('dialog', (dialog) => void dialog.accept())
  const restarted = page.waitForResponse((r) => r.url().endsWith('/environment/restart'))
  await page.getByRole('button', { name: 'Restart environment' }).click()
  expect((await restarted).ok()).toBe(true)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Terminal', exact: true }).click()
  output = ''
  await page.locator('.xterm').click()
  await page.keyboard.type('echo back-$((8*8))\n')
  await expect.poll(() => output, { timeout: 60_000 }).toContain('back-64')
  await page.getByRole('button', { name: /Back/ }).click()
  // A session that ended elsewhere returns to the sign-in page, and signing in to the same place
  await page.getByRole('button', { name: 'Tasks', exact: true }).click()
  // The next request of the open page finds out: its own polling, no click to race with
  await page.context().clearCookies()
  await expect(page.getByText('Your session has ended.', { exact: false })).toBeVisible()
  await expect(page).toHaveURL(/#\/tasks$/)
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(replaced)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByLabel('Authenticator or backup code').fill(secondCode)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible()

  // On a phone the navigation hides behind a button
  await page.setViewportSize({ width: 390, height: 844 })
  const sessions = page.getByRole('button', { name: 'Sessions', exact: true })
  await expect(sessions).toBeHidden()
  const menu = page.getByRole('button', { name: 'Menu' })
  await menu.click()
  // Escape closes the drawer and returns the keyboard to where it came from
  await page.keyboard.press('Escape')
  await expect(sessions).toBeHidden()
  await expect(menu).toBeFocused()
  await menu.click()
  await sessions.click()
  await expect(sessions).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Active Sessions' })).toBeVisible()
  expect(failures).toEqual([])
})
