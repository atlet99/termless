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

import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'

import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'
import { hashPassword } from '@termless/auth'
import { TOTP, URI } from 'otpauth'
import { afterAll, describe, expect, it } from 'vitest'

import { createAccount, endAllSessions, resetTwoFactor } from '../src/auth/accounts.js'
import { createAuth } from '../src/auth/better-auth.js'

/** The browser's next request: the cookies of a response, from the application's origin. */
const cookies = (headers: Headers): Headers =>
  new Headers({
    origin: 'http://localhost:3000',
    cookie: headers
      .getSetCookie()
      .map((cookie) => cookie.split(';')[0])
      .join('; '),
  })

// Needs a migrated PostgreSQL: sh hack/test-db.sh
const url = process.env.TEST_DATABASE_URL

describe.skipIf(url === undefined)('better-auth on PostgreSQL', () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url ?? '' }) })
  const auth = createAuth(prisma, { secret: randomUUID(), baseURL: 'http://localhost:3000' })
  const email = `${randomUUID()}@example.com`
  const password = 'an-existing-password'

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } })
    await prisma.$disconnect()
  })

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- inferred from better-auth
  const signIn = async () =>
    await auth.api.signInEmail({ body: { email, password }, returnHeaders: true })

  it('signs an existing user in after the backfill, then with two factors', async () => {
    await prisma.user.create({
      data: { email, passwordHash: await hashPassword(password), role: 'ADMIN' },
    })
    const migration = await readFile(
      new URL(
        '../../../prisma/migrations/20261203080000_better_auth/migration.sql',
        import.meta.url,
      ),
      'utf8',
    )
    const backfill = migration.slice(migration.indexOf('-- backfill'))
    for (const statement of backfill.split(';').filter((part) => part.includes('INSERT'))) {
      await prisma.$executeRawUnsafe(statement)
    }

    const first = await signIn()
    expect(first.response.user.email).toBe(email)
    const session = cookies(first.headers)

    const enabled = await auth.api.enableTwoFactor({ body: { password }, headers: session })
    if (!('totpURI' in enabled)) throw new Error('TOTP was not offered')
    const totp = URI.parse(enabled.totpURI)
    if (!(totp instanceof TOTP)) throw new Error('not a TOTP key')
    await auth.api.verifyTOTP({ body: { code: totp.generate() }, headers: session })

    const challenged = await signIn()
    expect(challenged.response).toMatchObject({ twoFactorRedirect: true })
    const [backup = ''] = enabled.backupCodes
    const pending = cookies(challenged.headers)
    const entered = await auth.api.verifyBackupCode({ body: { code: backup }, headers: pending })
    expect(entered.user.email).toBe(email)

    const retried = await signIn()
    const again = cookies(retried.headers)
    await expect(
      auth.api.verifyBackupCode({ body: { code: backup }, headers: again }),
    ).rejects.toThrow()
    const stored = await prisma.twoFactor.findFirst({ where: { user: { email } } })
    expect(stored?.backupCodes).not.toContain(backup)
  })

  it('covers what the routes will need: admin accounts, CLI tokens, ending sessions', async () => {
    const other = `${randomUUID()}@example.com`
    const created = await createAccount(auth, prisma, {
      email: other,
      role: 'DEVELOPER',
      password,
    })
    expect(created).toMatchObject({ role: 'DEVELOPER', mustChangePassword: true })

    // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- inferred from better-auth
    const enter = async (secret: string) =>
      await auth.api.signInEmail({ body: { email: other, password: secret }, returnHeaders: true })
    // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- inferred from better-auth
    const who = async (headers: Headers) => await auth.api.getSession({ headers })
    const browser = await enter(password)
    const terminal = await enter(password)
    const bearerHeaders = new Headers({ authorization: `Bearer ${terminal.response.token}` })
    const cli = await who(bearerHeaders)
    expect(cli?.user).toMatchObject({ email: other, role: 'DEVELOPER' })

    // A new password ends every other login
    const changed = await auth.api.changePassword({
      body: {
        currentPassword: password,
        newPassword: 'a-much-newer-password',
        revokeOtherSessions: true,
      },
      headers: cookies(browser.headers),
      returnHeaders: true,
    })
    expect(await who(bearerHeaders)).toBeNull()
    expect(await who(cookies(changed.headers))).not.toBeNull()
    await expect(enter(password)).rejects.toThrow()

    await endAllSessions(auth, created.id)
    expect(await who(cookies(changed.headers))).toBeNull()

    await prisma.user.update({ where: { id: created.id }, data: { twoFactorEnabled: true } })
    await resetTwoFactor(auth, prisma, created.id)
    const after = await enter('a-much-newer-password')
    expect(after.response.user.email).toBe(other)
    await prisma.user.delete({ where: { id: created.id } })
  })

  it('refuses sign-up', async () => {
    await expect(
      auth.api.signUpEmail({ body: { email: 'x@example.com', password, name: 'x' } }),
    ).rejects.toThrow()
  })
})
