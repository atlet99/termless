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

import { passwordConfirmSchema, totpSetupSchema } from '@termless/shared'

import { hasPassword } from '../../auth/accounts.js'
import { authHeaders, sendCookies, unlessRefused } from '../../auth/http.js'

import type { FastifyInstance, FastifyRequest } from 'fastify'

const limited = { rateLimit: { max: 5, timeWindow: '15 minutes' } }
const NOT_AUTHENTICATED = 'Not authenticated'
const WRONG_PASSWORD = 'Current password is wrong'

/**
 * Two-factor authentication (better-auth's twoFactor plugin) is every user's own choice; an ADMIN
 * can only switch it off.
 */
export async function registerTotpRoutes(fastify: FastifyInstance) {
  const { auth } = fastify

  /** A browser or CLI login of an account with a password: never an API token. */
  async function account(request: FastifyRequest) {
    if (!request.user || !request.loginId) return null
    const user = await fastify.prisma.user.findUnique({ where: { id: request.user.id } })
    return user && (await hasPassword(fastify.prisma, user.id)) ? user : null
  }

  fastify.get(
    '/auth/totp',
    { schema: { tags: ['auth'], description: 'Two-factor authentication status' } },
    async (request, reply) => {
      const user = await account(request)
      if (!user) return reply.code(401).send({ error: NOT_AUTHENTICATED })
      if (!user.twoFactorEnabled) return { enabled: false, backupCodesLeft: 0 }
      const stored = await auth.api.viewBackupCodes({ body: { userId: user.id } })
      return { enabled: true, backupCodesLeft: stored.backupCodes.length }
    },
  )

  fastify.post(
    '/auth/totp/setup',
    {
      schema: {
        body: passwordConfirmSchema,
        tags: ['auth'],
        description: 'Start enabling two-factor authentication',
      },
      config: limited,
    },
    async (request, reply) => {
      const user = await account(request)
      if (!user) return reply.code(401).send({ error: NOT_AUTHENTICATED })
      const { currentPassword } = passwordConfirmSchema.parse(request.body)
      if (user.twoFactorEnabled) return reply.code(409).send({ error: 'Already enabled' })

      const offered = await unlessRefused(
        auth.api.enableTwoFactor({
          body: { password: currentPassword },
          headers: authHeaders(request),
        }),
      )
      if (!offered || !('totpURI' in offered)) {
        return reply.code(400).send({ error: WRONG_PASSWORD })
      }
      return {
        uri: offered.totpURI,
        secret: new URL(offered.totpURI).searchParams.get('secret'),
        // Valid only once the first code is confirmed
        backupCodes: offered.backupCodes,
      }
    },
  )

  fastify.post(
    '/auth/totp/verify',
    {
      schema: {
        body: totpSetupSchema,
        tags: ['auth'],
        description: 'Confirm the first code and switch two-factor authentication on',
      },
      config: limited,
    },
    async (request, reply) => {
      const user = await account(request)
      if (!user) return reply.code(401).send({ error: NOT_AUTHENTICATED })
      const { totpCode } = totpSetupSchema.parse(request.body)
      const confirmed = await unlessRefused(
        auth.api.verifyTOTP({
          body: { code: totpCode },
          headers: authHeaders(request),
          returnHeaders: true,
        }),
      )
      if (!confirmed) return reply.code(400).send({ error: 'Invalid code' })
      sendCookies(reply, confirmed.headers)
      void fastify.audit(user.id, 'auth.totp.enable', undefined, request.ip)
      return { ok: true }
    },
  )

  fastify.post(
    '/auth/totp/disable',
    {
      schema: {
        body: passwordConfirmSchema,
        tags: ['auth'],
        description: 'Disable two-factor authentication',
      },
      config: limited,
    },
    async (request, reply) => {
      const user = await account(request)
      if (!user) return reply.code(401).send({ error: NOT_AUTHENTICATED })
      const { currentPassword } = passwordConfirmSchema.parse(request.body)
      const disabled = await unlessRefused(
        auth.api.disableTwoFactor({
          body: { password: currentPassword },
          headers: authHeaders(request),
          returnHeaders: true,
        }),
      )
      if (!disabled) return reply.code(400).send({ error: WRONG_PASSWORD })
      sendCookies(reply, disabled.headers)
      void fastify.audit(user.id, 'auth.totp.disable', undefined, request.ip)
      return { ok: true }
    },
  )
}
