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

import { generateTotpSecret, getRedisClient, verifyPassword } from '@termless/auth'
import { passwordConfirmSchema, totpDisableSchema, totpSetupSchema } from '@termless/shared'

import { newBackupCodes, sealTotpSecret, useSecondFactor, useTotpCode } from '../../lib/totp.js'

import type { FastifyInstance, FastifyRequest } from 'fastify'

const ENROL_TTL_SECONDS = 10 * 60
const NOT_AUTHENTICATED = 'Not authenticated'
const limited = { rateLimit: { max: 5, timeWindow: '15 minutes' } }

export const totpPendingKey = (userId: string) => `termless:totp:pending:${userId}`

export const totpDisabled = { totpSecret: null, totpVerified: false, totpBackupCodes: [] }

/** Two-factor authentication is every user's own choice; ADMIN can only switch it off. */
export async function registerTotpRoutes(fastify: FastifyInstance) {
  const redisUrl = process.env.REDIS_URL ?? ''

  /** A browser or CLI login of an account with a password: never an API token. */
  async function account(request: FastifyRequest) {
    if (!request.user || !request.loginKey || !redisUrl) return null
    const user = await fastify.prisma.user.findUnique({ where: { id: request.user.id } })
    return user?.passwordHash ? { ...user, passwordHash: user.passwordHash } : null
  }

  fastify.get(
    '/auth/totp',
    { schema: { tags: ['auth'], description: 'Two-factor authentication status' } },
    async (request, reply) => {
      const user = await account(request)
      if (!user) return reply.code(401).send({ error: NOT_AUTHENTICATED })
      return { enabled: user.totpVerified, backupCodesLeft: user.totpBackupCodes.length }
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
      if (!(await verifyPassword(currentPassword, user.passwordHash))) {
        return reply.code(400).send({ error: 'Current password is wrong' })
      }
      if (user.totpVerified) return reply.code(409).send({ error: 'Already enabled' })

      const pending = generateTotpSecret(user.email)
      const redis = await getRedisClient(redisUrl)
      await redis.set(totpPendingKey(user.id), pending.secret, {
        expiration: { type: 'EX', value: ENROL_TTL_SECONDS },
      })
      return pending
    },
  )

  fastify.post(
    '/auth/totp/verify',
    {
      schema: {
        body: totpSetupSchema,
        tags: ['auth'],
        description: 'Confirm the first code and receive the backup codes',
      },
      config: limited,
    },
    async (request, reply) => {
      const user = await account(request)
      if (!user) return reply.code(401).send({ error: NOT_AUTHENTICATED })
      const { totpCode } = totpSetupSchema.parse(request.body)
      const redis = await getRedisClient(redisUrl)
      const secret = await redis.get(totpPendingKey(user.id))
      if (!secret || !(await useTotpCode(redisUrl, user.id, secret, totpCode))) {
        return reply.code(400).send({ error: 'Invalid code or the setup expired' })
      }
      const { codes, hashes } = newBackupCodes()
      await fastify.prisma.user.update({
        where: { id: user.id },
        data: { totpSecret: sealTotpSecret(secret), totpVerified: true, totpBackupCodes: hashes },
      })
      await redis.del(totpPendingKey(user.id))
      void fastify.audit(user.id, 'auth.totp.enable', undefined, request.ip)
      return { backupCodes: codes }
    },
  )

  fastify.post(
    '/auth/totp/disable',
    {
      schema: {
        body: totpDisableSchema,
        tags: ['auth'],
        description: 'Disable two-factor authentication',
      },
      config: limited,
    },
    async (request, reply) => {
      const user = await account(request)
      if (!user) return reply.code(401).send({ error: NOT_AUTHENTICATED })
      const body = totpDisableSchema.parse(request.body)
      if (
        !user.totpVerified ||
        !(await verifyPassword(body.currentPassword, user.passwordHash)) ||
        !(await useSecondFactor(fastify.prisma, redisUrl, user, body.totpCode))
      ) {
        return reply.code(400).send({ error: 'Wrong password or code' })
      }
      await fastify.prisma.user.update({ where: { id: user.id }, data: totpDisabled })
      void fastify.audit(user.id, 'auth.totp.disable', undefined, request.ip)
      return { ok: true }
    },
  )
}
