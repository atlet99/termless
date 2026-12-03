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

import { hashPassword, verifyPassword } from '@termless/auth'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { bearer } from 'better-auth/plugins/bearer'
import { twoFactor } from 'better-auth/plugins/two-factor'

import type { PrismaClient } from '@prisma/client'

const SESSION_TTL_SECONDS = 8 * 60 * 60

/**
 * Authentication by better-auth. Not routed yet: docs/auth-migration.md has the steps. The admin
 * plugin is left out on purpose, it brings impersonation.
 */
export function createAuth(prisma: PrismaClient, options: { secret: string; baseURL: string }) {
  return betterAuth({
    appName: 'Termless',
    secret: options.secret,
    baseURL: options.baseURL,
    basePath: '/auth/v2',
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    telemetry: { enabled: false },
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
    session: { modelName: 'authSession', expiresIn: SESSION_TTL_SECONDS },
    plugins: [
      twoFactor({ issuer: 'Termless', backupCodeOptions: { storeBackupCodes: 'encrypted' } }),
      // The CLI keeps the session token instead of a cookie
      bearer(),
    ],
  })
}
