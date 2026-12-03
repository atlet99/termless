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

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/naming-convention, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/require-await, @typescript-eslint/restrict-template-expressions, @typescript-eslint/explicit-function-return-type, @typescript-eslint/no-non-null-assertion, @typescript-eslint/strict-boolean-expressions, unicorn/no-await-expression-member -- test doubles and fixtures */
import { hashPassword } from '@termless/auth'
import { type TOTP, URI } from 'otpauth'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { buildApp } from '../src/app.js'
import { findOrCreateOidcUser } from '../src/routes/auth/index.js'
import { authStore, cookieOf } from './auth-store.js'

type Row = Record<string, any>

const PASSWORD = 'correct-horse-battery'
const ADMIN_EMAIL = 'admin@example.com'
const users: Row[] = []
const store = authStore(users)
const sessions: Row[] = [{ id: 's1', userId: 'dev', tool: 'BASH', tmuxSession: 'termless-s1' }]

function matches(row: Row, where: Row): boolean {
  const flat: Row = where.oidcIssuer_oidcSubject ?? where
  return Object.entries(flat).every(([key, value]) => row[key] === value)
}

function table(source: Row[] | (() => Row[])) {
  const all = () => (typeof source === 'function' ? source() : source)
  return {
    findUnique: async ({ where }: Row) => all().find((row) => matches(row, where)) ?? null,
    findMany: async () => [],
    findFirst: async ({ where }: Row) => all().find((row) => matches(row, where)) ?? null,
    deleteMany: async ({ where }: Row) => {
      const found = all().filter((row) => matches(row, where))
      for (const row of found) all().splice(all().indexOf(row), 1)
      return { count: found.length }
    },
    create: async ({ data }: Row) => {
      const row = { id: `u${all().length}`, ...data }
      all().push(row)
      return row
    },
    update: async ({ where, data }: Row) =>
      Object.assign(all().find((row) => matches(row, where))!, data),
  }
}

const prisma: any = {
  user: table(() => store.tables.user),
  session: table(sessions),
  apiToken: table([]),
  account: table(() => store.tables.account),
  authSession: table(() => store.tables.authSession),
  twoFactor: table(() => store.tables.twoFactor),
  webhook: table([]),
  auditLog: table([]),
}

let app: Awaited<ReturnType<typeof buildApp>>
let nextIp = 1

function login(email: string, totpCode?: string) {
  return app.inject({
    method: 'POST',
    url: '/auth/login',
    remoteAddress: `10.1.0.${nextIp++}`,
    payload: { email, password: PASSWORD, ...(totpCode ? { totpCode } : {}) },
  })
}

const cookieFor = (id: string) => cookieOf(app, id)

async function addUser(id: string, role: string, extra: Row = {}) {
  store.tables.user.push({ id, role, email: `${id}@example.com`, displayName: id, ...extra })
  store.tables.account.push({
    id: `a-${id}`,
    userId: id,
    accountId: id,
    providerId: 'credential',
    password: await hashPassword(PASSWORD),
  })
}

/** The Cookie header a response asks the browser to keep. */
const issuedCookie = (response: { cookies: { name: string; value: string }[] }) =>
  response.cookies
    .filter(({ value }) => value !== '')
    .map(({ name, value }) => `${name}=${encodeURIComponent(value)}`)
    .join('; ')

async function closeCode(cookie: string, path: string): Promise<number> {
  let closed: Promise<number> | undefined
  await app.injectWS(
    path,
    { headers: { cookie } },
    {
      onInit: (socket: any) => {
        closed = new Promise((resolve) => socket.on('close', resolve))
      },
    },
  )
  return closed!
}

beforeAll(async () => {
  for (const [id, role] of [
    ['admin', 'ADMIN'],
    ['dev', 'DEVELOPER'],
    ['other', 'DEVELOPER'],
    ['viewer', 'VIEWER'],
  ] as const) {
    await addUser(id, role)
  }
  process.env.RUNNER_URL = 'http://127.0.0.1:1'
  app = await buildApp(prisma, false, store.database)
  await app.ready()
})

afterAll(async () => {
  await app.close()
})

describe('first login of a privileged account', () => {
  it('leaves two-factor authentication to the user, with backup codes and an ADMIN reset', async () => {
    const plain = await login(ADMIN_EMAIL)
    expect(plain.statusCode).toBe(200)
    expect(plain.cookies[0]).toMatchObject({ name: 'termless.session_token', httpOnly: true })
    let cookie = issuedCookie(plain)
    const post = (url: string, payload: Row) =>
      app.inject({ method: 'POST', url, headers: { cookie }, payload })

    expect((await post('/auth/totp/setup', { currentPassword: 'wrong' })).statusCode).toBe(400)
    const setup = await post('/auth/totp/setup', { currentPassword: PASSWORD })
    const totp = URI.parse(setup.json().uri) as TOTP
    const [backup = ''] = setup.json().backupCodes as string[]
    const confirmed = await post('/auth/totp/verify', { totpCode: totp.generate() })
    expect(confirmed.statusCode).toBe(200)
    cookie = issuedCookie(confirmed)
    // Secret and backup codes are not stored as they are
    expect(store.tables.twoFactor[0]?.secret).not.toContain(totp.secret.base32)
    expect(store.tables.twoFactor[0]?.backupCodes).not.toContain(backup)
    expect((await app.inject({ url: '/auth/totp', headers: { cookie } })).json().enabled).toBe(true)

    expect((await login(ADMIN_EMAIL)).json().code).toBe('TOTP_REQUIRED')
    const code = totp.generate()
    expect((await login(ADMIN_EMAIL, code)).statusCode).toBe(200)
    // An observed code cannot be used a second time
    expect((await login(ADMIN_EMAIL, code)).statusCode).toBe(401)
    expect((await login(ADMIN_EMAIL, backup)).statusCode).toBe(200)
    expect((await login(ADMIN_EMAIL, backup)).statusCode).toBe(401)

    const reset = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users/admin/totp/reset',
      headers: { cookie: await cookieFor('admin') },
    })
    expect(reset.statusCode).toBe(200)
    expect((await login(ADMIN_EMAIL)).statusCode).toBe(200)
  })

  it('answers invalid input with 400, not 500', async () => {
    const response = await app.inject({ method: 'POST', url: '/auth/login', payload: {} })
    expect(response.statusCode).toBe(400)
  })
})

describe('foreign origin', () => {
  it('rejects cross-site writes and websocket upgrades', async () => {
    const cookie = await cookieFor('dev')
    const logout = (origin: string) =>
      app.inject({ method: 'POST', url: '/auth/logout', headers: { origin, host: 'hub.test' } })

    expect((await logout('https://evil.test')).statusCode).toBe(403)
    expect((await logout('https://hub.test')).statusCode).toBe(200)
    await expect(
      app.injectWS('/ws/terminal/s1', { headers: { cookie, origin: 'https://evil.test' } }),
    ).rejects.toThrow('403')
  })
})

describe("another user's session", () => {
  it('is closed to strangers and to ADMIN without an invite', async () => {
    expect(await closeCode(await cookieFor('other'), '/ws/terminal/s1')).toBe(4003)
    expect(await closeCode(await cookieFor('admin'), '/ws/terminal/s1')).toBe(4003)

    const exec = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions/s1/exec',
      headers: { cookie: await cookieFor('admin') },
      payload: { command: 'id' },
    })
    expect(exec.statusCode).toBe(403)
  })

  it('opens with an invite for DEVELOPER but never for VIEWER', async () => {
    const invite = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions/s1/invite',
      headers: { cookie: await cookieFor('dev') },
      payload: { expiresIn: '1h' },
    })
    const path = `/ws/terminal/s1?inviteToken=${invite.json().inviteToken}`
    // 1011: access granted, there is just no runner behind this test
    expect(await closeCode(await cookieFor('other'), path)).toBe(1011)
    expect(await closeCode(await cookieFor('viewer'), path)).toBe(4003)
  })
})

describe('role change', () => {
  it('revokes existing sessions of that user', async () => {
    // The runner replaces the container when sudo is granted or revoked
    vi.stubGlobal('fetch', async () => Response.json({ ok: true }))
    const victim = await cookieFor('other')
    const change = await app.inject({
      method: 'PUT',
      url: '/api/v1/admin/users/other/role',
      headers: { cookie: await cookieFor('admin') },
      payload: { role: 'VIEWER' },
    })
    vi.unstubAllGlobals()
    expect(change.statusCode).toBe(200)
    expect((await app.inject({ url: '/auth/me', headers: { cookie: victim } })).statusCode).toBe(
      401,
    )
  })
})

describe('OIDC account linking', () => {
  const claims = { iss: 'https://idp.test', sub: 'abc', email: 'dev@example.com' }

  it('gives a new account only to listed addresses', async () => {
    const stranger = { ...claims, email: 'someone@elsewhere.test', email_verified: true }
    expect(await findOrCreateOidcUser(app, stranger)).toBeNull()
  })

  it('never takes over a password account or trusts an unverified email', async () => {
    expect(await findOrCreateOidcUser(app, { ...claims, email_verified: true })).toBeNull()
    expect(await findOrCreateOidcUser(app, { ...claims, email: 'new@example.com' })).toBeNull()
  })

  it('creates a user once and then matches by issuer and subject', async () => {
    vi.stubEnv('OIDC_ALLOWED_EMAILS', '@example.com')
    const verified = { ...claims, email: 'sso@example.com', email_verified: true }
    const created = await findOrCreateOidcUser(app, verified)
    const again = await findOrCreateOidcUser(app, { ...claims, email: 'changed@example.com' })
    expect(again?.id).toBe(created?.id)
  })

  it('blocks everything until a default password is replaced', async () => {
    await addUser('fresh', 'DEVELOPER', { mustChangePassword: true })
    const entered = await login('fresh@example.com')
    expect(entered.json().user.mustChangePassword).toBe(true)
    const cookie = issuedCookie(entered)

    const blocked = await app.inject({
      method: 'GET',
      url: '/api/v1/sessions',
      headers: { cookie },
    })
    expect(blocked.json().code).toBe('PASSWORD_CHANGE_REQUIRED')

    const change = (newPassword: string) =>
      app.inject({
        method: 'POST',
        url: '/auth/password',
        headers: { cookie },
        payload: { currentPassword: PASSWORD, newPassword },
      })
    expect((await change(PASSWORD)).statusCode).toBe(400)
    const changed = await change('a-brand-new-password')
    expect(changed.json().user.mustChangePassword).toBeUndefined()

    const old = await app.inject({ method: 'GET', url: '/auth/me', headers: { cookie } })
    expect(old.statusCode).toBe(401)
    const allowed = await app.inject({
      method: 'GET',
      url: '/api/v1/sessions',
      headers: { cookie: issuedCookie(changed) },
    })
    expect(allowed.statusCode).toBe(200)
  })
})
