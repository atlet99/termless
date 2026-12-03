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

/* eslint-disable @typescript-eslint/no-explicit-any -- test double */
import { memoryAdapter } from 'better-auth/adapters/memory'

import { openSession } from '../src/auth/http.js'

import type { Auth } from '../src/auth/better-auth.js'
import type { FastifyInstance } from 'fastify'

/**
 * better-auth keeps its tables in the arrays the fake Prisma client reads, so both see one database.
 */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- a literal
export function authStore(users: Record<string, any>[]) {
  const tables = {
    user: users,
    authSession: [] as Record<string, any>[],
    account: [] as Record<string, any>[],
    verification: [] as Record<string, any>[],
    twoFactor: [] as Record<string, any>[],
  }
  // The adapter replaces a whole table on delete: read rows through `tables`, never keep an array
  return { tables, database: memoryAdapter(tables) }
}

/** The Cookie header of a freshly opened login. */
export async function cookieOf(app: FastifyInstance, userId: string): Promise<string> {
  // The decoration is declared in src/types, which lint does not load for test helpers
  const { auth } = app as unknown as { auth: Auth }
  const { cookie } = await openSession(auth, userId)
  return cookie.split(';', 1)[0] ?? ''
}
