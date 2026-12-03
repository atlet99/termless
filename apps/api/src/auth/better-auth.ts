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

import { hkdfSync } from 'node:crypto'

import { hashPassword, verifyPassword } from '@termless/auth'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { bearer } from 'better-auth/plugins/bearer'
import { twoFactor } from 'better-auth/plugins/two-factor'

import type { PrismaClient } from '@prisma/client'
import type { BetterAuthOptions } from 'better-auth'

const SESSION_REFRESH_SECONDS = 5 * 60

/** BETTER_AUTH_SECRET, or a key of its own derived from ENCRYPTION_KEY: no new setting needed. */
function authSecret(): string {
  if (process.env.BETTER_AUTH_SECRET) return process.env.BETTER_AUTH_SECRET
  const key = process.env.ENCRYPTION_KEY
  if (!key) {
    if (process.env.NODE_ENV === 'production') throw new Error('ENCRYPTION_KEY is not set')
    return 'development-only-secret-without-encryption-key'
  }
  return Buffer.from(hkdfSync('sha256', key, '', 'termless/better-auth', 32)).toString('hex')
}

export const authBaseUrl = () => process.env.API_PUBLIC_URL || 'http://localhost:3000'

/**
 * Authentication is better-auth, called from our own /auth/* routes (docs/auth-migration.md). Its
 * handler is not mounted and its admin plugin is left out: that one brings impersonation.
 */
export function createAuth(prisma: PrismaClient, database?: BetterAuthOptions['database']) {
  const baseURL = authBaseUrl()
  // Sliding: a login used within this time stays
  const ttlHours = Number(process.env.SESSION_TTL_HOURS) || 24
  return betterAuth({
    appName: 'Termless',
    secret: authSecret(),
    baseURL,
    database: database ?? prismaAdapter(prisma, { provider: 'postgresql' }),
    telemetry: { enabled: false },
    // Failed logins are the callers' business and are answered and counted there
    logger: { disabled: process.env.NODE_ENV === 'test' },
    emailAndPassword: {
      enabled: true,
      // Accounts are created by an administrator only
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      // argon2id as before: existing password hashes stay valid
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => verifyPassword(password, hash),
      },
    },
    user: {
      fields: { name: 'displayName' },
      additionalFields: {
        role: { type: 'string', input: false },
        mustChangePassword: { type: 'boolean', input: false },
      },
    },
    session: {
      modelName: 'authSession',
      expiresIn: ttlHours * 60 * 60,
      // An active login slides forward
      updateAge: SESSION_REFRESH_SECONDS,
    },
    advanced: { cookiePrefix: 'termless', useSecureCookies: baseURL.startsWith('https://') },
    plugins: [
      twoFactor({ issuer: 'Termless', backupCodeOptions: { storeBackupCodes: 'encrypted' } }),
      // The CLI keeps the session token instead of a cookie
      bearer(),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>
