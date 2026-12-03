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

import { getRedisClient } from '@termless/auth'
import { APIError } from 'better-auth/api'
import { serializeSignedCookie } from 'better-call'

import { authBaseUrl, type Auth } from './better-auth.js'

import type { AuthenticatedUser, Role } from '@termless/shared'
import type { FastifyReply, FastifyRequest } from 'fastify'

/** What better-auth needs of a Fastify request. The origin was checked by plugins/auth.ts. */
export function authHeaders(request: FastifyRequest): Headers {
  const headers = new Headers()
  headers.set('origin', new URL(authBaseUrl()).origin)
  headers.set('x-forwarded-for', request.ip)
  headers.set('user-agent', request.headers['user-agent'] ?? '')
  if (request.headers.cookie) headers.set('cookie', request.headers.cookie)
  if (request.headers.authorization) headers.set('authorization', request.headers.authorization)
  return headers
}

/** The headers of a following call within the same request: with the cookies just issued. */
export function withCookies(headers: Headers, issued: Headers): Headers {
  const next = new Headers(headers)
  const cookies = issued.getSetCookie().map((cookie) => cookie.split(';', 1)[0] ?? '')
  next.set('cookie', cookies.join('; '))
  return next
}

export function sendCookies(reply: FastifyReply, issued: Headers): void {
  const cookies = issued.getSetCookie()
  if (cookies.length > 0) void reply.header('set-cookie', cookies)
}

export function profileOf(user: {
  id: string
  email: string
  displayName?: string | null
  name?: string | null
  role?: unknown
  mustChangePassword?: unknown
}): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName ?? user.name ?? null,
    role: user.role as Role,
    ...(user.mustChangePassword === true && { mustChangePassword: true }),
  }
}

/** For a login that was proved elsewhere (OIDC): a session and its signed cookie. */
export async function openSession(auth: Auth, userId: string) {
  const context = await auth.$context
  const session = await context.internalAdapter.createSession(userId)
  const { name, attributes } = context.authCookies.sessionToken
  const cookie = await serializeSignedCookie(name, session.token, context.secret, attributes)
  return { token: session.token, cookie }
}

/** Turns a refusal of better-auth into null; anything else stays an error. */
export async function unlessRefused<T>(call: Promise<T>): Promise<T | null> {
  try {
    return await call
  } catch (error) {
    if (error instanceof APIError) return null
    throw error
  }
}

// A code stays valid for the previous, current and next 30 second step
const CODE_LIFETIME_SECONDS = 90

/** better-auth accepts an authenticator code again while it is valid: here it works once. */
export async function burnCode(redisUrl: string, userKey: string, code: string): Promise<boolean> {
  const redis = await getRedisClient(redisUrl)
  const first = await redis.set(`termless:totp-used:${userKey}:${code}`, '1', {
    condition: 'NX',
    expiration: { type: 'EX', value: CODE_LIFETIME_SECONDS },
  })
  return first !== null
}
