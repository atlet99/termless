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

import {
  createSession,
  destroySession,
  generateTotpSecret,
  getRedisClient,
  verifyPassword,
  hashPassword,
  revokeUserSessions,
} from '@termless/auth'
import {
  authAttemptsTotal,
  loginSchema,
  totpSetupSchema,
  changePasswordSchema,
} from '@termless/shared'
import type { AuthenticatedUser } from '@termless/shared'
import { openTotpSecret, sealTotpSecret, useTotpCode } from '../../lib/totp.js'
import { triggerWebhook } from '../webhooks/index.js'
import { eventBus } from '../../lib/event-bus.js'
import type { User } from '@prisma/client'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

const AUTH_LOGIN_ACTION = 'auth.login'
const SESSION_COOKIE = 'termless_session'
const OIDC_STATE_COOKIE = 'termless_oidc_state'
const SESSION_TTL_SECONDS = 8 * 60 * 60
const TOTP_ENROL_TTL_SECONDS = 10 * 60

const totpPendingKey = (userId: string) => `termless:totp:pending:${userId}`

function cookieOptions(request: FastifyRequest) {
  // Secure follows the real scheme (trustProxy), so plain-HTTP installs can still log in
  return {
    httpOnly: true,
    secure: request.protocol === 'https',
    sameSite: 'lax' as const,
    path: '/',
  }
}

function oidcRedirectUri(): string {
  return process.env.OIDC_REDIRECT_URI ?? `${process.env.API_PUBLIC_URL ?? ''}/auth/oidc/callback`
}

async function startSession(
  request: FastifyRequest,
  reply: FastifyReply,
  redisUrl: string,
  user: User,
): Promise<{ token: string; user: AuthenticatedUser }> {
  const profile: AuthenticatedUser = {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    ...(user.mustChangePassword && { mustChangePassword: true }),
  }
  const token = await createSession(redisUrl, profile, SESSION_TTL_SECONDS)
  reply.setCookie(SESSION_COOKIE, token, { ...cookieOptions(request), maxAge: SESSION_TTL_SECONDS })
  return { token, user: profile }
}

/** Returns the secret being enrolled, creating it once so a retried login shows the same one. */
async function pendingTotp(redisUrl: string, user: User) {
  const redis = await getRedisClient(redisUrl)
  const stored = await redis.get(totpPendingKey(user.id))
  if (stored) return JSON.parse(stored) as { secret: string; uri: string }
  const created = generateTotpSecret(user.email)
  await redis.set(totpPendingKey(user.id), JSON.stringify(created), {
    expiration: { type: 'EX', value: TOTP_ENROL_TTL_SECONDS },
  })
  return created
}

async function confirmTotp(
  fastify: FastifyInstance,
  redisUrl: string,
  userId: string,
  code: string,
): Promise<boolean> {
  const redis = await getRedisClient(redisUrl)
  const stored = await redis.get(totpPendingKey(userId))
  if (!stored) return false
  const { secret } = JSON.parse(stored) as { secret: string }
  if (!(await useTotpCode(redisUrl, userId, secret, code))) return false
  await fastify.prisma.user.update({
    where: { id: userId },
    data: { totpSecret: sealTotpSecret(secret), totpVerified: true },
  })
  await redis.del(totpPendingKey(userId))
  return true
}

/**
 * Identity is (issuer, subject). Email only links a pre-created account that has no password and
 * no identity yet, and only when the provider says the email is verified.
 */
export async function findOrCreateOidcUser(
  fastify: FastifyInstance,
  claims: Record<string, unknown>,
): Promise<User | null> {
  const oidcIssuer = String(claims.iss)
  const oidcSubject = String(claims.sub)
  const known = await fastify.prisma.user.findUnique({
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Prisma composite key
    where: { oidcIssuer_oidcSubject: { oidcIssuer, oidcSubject } },
  })
  if (known) return known

  const email = typeof claims.email === 'string' ? claims.email : ''
  if (!email || claims.email_verified !== true) return null

  const identity = { oidcIssuer, oidcSubject }
  const existing = await fastify.prisma.user.findUnique({ where: { email } })
  if (!existing) {
    const displayName = typeof claims.name === 'string' ? claims.name : email
    return fastify.prisma.user.create({
      data: { email, displayName, role: 'DEVELOPER', ...identity },
    })
  }
  if (existing.passwordHash || existing.oidcSubject) return null
  return fastify.prisma.user.update({ where: { id: existing.id }, data: identity })
}

export async function registerAuthRoutes(fastify: FastifyInstance) {
  const redisUrl = process.env.REDIS_URL

  fastify.get(
    '/auth/config',
    { schema: { tags: ['auth'], description: 'Available login methods' } },
    async () => ({ oidc: !!(process.env.OIDC_ISSUER_URL && process.env.OIDC_CLIENT_ID) }),
  )

  fastify.post(
    '/auth/login',
    {
      schema: { body: loginSchema, tags: ['auth'], description: 'Local authentication' },
      config: {
        rateLimit: { max: 5, timeWindow: '15 minutes' },
      },
    },
    async (request, reply) => {
      const body = loginSchema.parse(request.body)
      if (!redisUrl) return reply.code(500).send({ error: 'Redis not configured' })

      const fail = (code: number, payload: Record<string, unknown>) => {
        authAttemptsTotal.inc({ mode: 'local', result: 'failure' })
        return reply.code(code).send(payload)
      }

      const user = await fastify.prisma.user.findUnique({ where: { email: body.email } })
      if (!user?.passwordHash || !(await verifyPassword(body.password, user.passwordHash))) {
        return fail(401, { error: 'Invalid credentials' })
      }

      if (user.totpSecret && user.totpVerified) {
        if (!body.totpCode) return fail(401, { error: 'TOTP code required', code: 'TOTP_REQUIRED' })
        const secret = openTotpSecret(user.totpSecret)
        if (!(await useTotpCode(redisUrl, user.id, secret, body.totpCode))) {
          return fail(401, { error: 'Invalid TOTP code', code: 'TOTP_REQUIRED' })
        }
      } else if (user.role === 'ADMIN' || user.role === 'OPERATOR') {
        // First login of a privileged account: enrol here, no session until the code is confirmed
        const confirmed =
          !!body.totpCode && (await confirmTotp(fastify, redisUrl, user.id, body.totpCode))
        if (!confirmed) {
          return fail(403, {
            error: 'TOTP setup required',
            code: 'TOTP_SETUP_REQUIRED',
            ...(await pendingTotp(redisUrl, user)),
          })
        }
      }

      const session = await startSession(request, reply, redisUrl, user)

      authAttemptsTotal.inc({ mode: 'local', result: 'success' })
      void fastify.audit(user.id, AUTH_LOGIN_ACTION, undefined, request.ip)
      void triggerWebhook(fastify, AUTH_LOGIN_ACTION, { userId: user.id }, user.id)
      eventBus.publish(user.id, {
        type: AUTH_LOGIN_ACTION,
        timestamp: new Date().toISOString(),
        data: { userId: user.id },
      })

      return session
    },
  )

  fastify.post(
    '/auth/password',
    {
      schema: { body: changePasswordSchema, tags: ['auth'], description: 'Change own password' },
      config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
    },
    async (request, reply) => {
      // A browser or CLI login only: an API token must not take over the account
      if (!request.user || !request.loginKey) {
        return reply.code(401).send({ error: 'Not authenticated' })
      }
      if (!redisUrl) return reply.code(500).send({ error: 'Redis not configured' })
      const body = changePasswordSchema.parse(request.body)

      const user = await fastify.prisma.user.findUnique({ where: { id: request.user.id } })
      const current = user?.passwordHash
      if (!user || !current || !(await verifyPassword(body.currentPassword, current))) {
        return reply.code(400).send({ error: 'Current password is wrong' })
      }
      if (body.newPassword === body.currentPassword) {
        return reply.code(400).send({ error: 'The new password must differ from the current one' })
      }

      const updated = await fastify.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(body.newPassword), mustChangePassword: false },
      })
      // Every other login, and every terminal opened with it, ends here
      await revokeUserSessions(redisUrl, user.id)
      void fastify.audit(user.id, 'auth.password.change', undefined, request.ip)
      return startSession(request, reply, redisUrl, updated)
    },
  )

  fastify.post(
    '/auth/logout',
    {
      schema: { tags: ['auth'], description: 'Destroy session' },
    },
    async (request, reply) => {
      const bearer = request.headers.authorization?.replace(/^Bearer /, '')
      for (const token of [bearer, request.cookies[SESSION_COOKIE]]) {
        if (token && redisUrl) await destroySession(redisUrl, token)
      }
      reply.clearCookie(SESSION_COOKIE, { path: '/' })
      return { ok: true }
    },
  )

  fastify.get(
    '/auth/me',
    {
      schema: { tags: ['auth'], description: 'Get current user from session' },
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({ error: 'Not authenticated' })
      }
      return { user: request.user }
    },
  )

  fastify.get(
    '/auth/oidc/start',
    {
      schema: { tags: ['auth'], description: 'Start OIDC flow' },
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (_request, reply) => {
      const issuerUrl = process.env.OIDC_ISSUER_URL
      const clientId = process.env.OIDC_CLIENT_ID

      if (!issuerUrl || !clientId) {
        return reply
          .code(501)
          .send({ error: 'OIDC not configured. Set OIDC_ISSUER_URL and OIDC_CLIENT_ID.' })
      }

      try {
        const oidc = await import('openid-client')
        const config = await oidc.discovery(
          new URL(issuerUrl),
          clientId,
          undefined,
          oidc.ClientSecretPost(process.env.OIDC_CLIENT_SECRET ?? ''),
        )

        const codeVerifier = oidc.randomPKCECodeVerifier()
        const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier)
        const state = oidc.randomState()
        const nonce = oidc.randomNonce()

        if (redisUrl) {
          const { getRedisClient } = await import('@termless/auth')
          const redis = await getRedisClient(redisUrl)
          await redis.set(`termless:oidc:${state}`, JSON.stringify({ codeVerifier, nonce }), {
            expiration: { type: 'EX', value: 300 },
          })
        }

        const redirectUri = oidcRedirectUri()
        const authEndpoint = config.serverMetadata().authorization_endpoint
        if (!authEndpoint) return await reply.code(500).send({ error: 'No authorization endpoint' })
        const authUrl = new URL(authEndpoint)
        authUrl.searchParams.set('client_id', clientId)
        authUrl.searchParams.set('response_type', 'code')
        authUrl.searchParams.set('scope', 'openid email profile')
        authUrl.searchParams.set('code_challenge', codeChallenge)
        authUrl.searchParams.set('code_challenge_method', 'S256')
        authUrl.searchParams.set('state', state)
        authUrl.searchParams.set('nonce', nonce)
        authUrl.searchParams.set('redirect_uri', redirectUri)

        // Binds the flow to this browser, otherwise anyone's callback URL logs the victim in
        reply.setCookie(OIDC_STATE_COOKIE, state, { ...cookieOptions(_request), maxAge: 300 })
        return await reply.redirect(authUrl.toString())
      } catch {
        return reply.code(500).send({ error: 'OIDC discovery failed' })
      }
    },
  )

  fastify.get(
    '/auth/oidc/callback',
    {
      schema: { tags: ['auth'], hide: true, description: 'OIDC callback' },
    },
    async (request, reply) => {
      const issuerUrl = process.env.OIDC_ISSUER_URL
      const clientId = process.env.OIDC_CLIENT_ID
      const redirectUri = oidcRedirectUri()

      if (!issuerUrl || !clientId || !redisUrl) {
        return reply.code(501).send({ error: 'OIDC not configured' })
      }

      const query = request.query as Record<string, string | undefined>
      const state = query.state
      if (!state) return reply.code(400).send({ error: 'Missing state' })
      if (request.cookies[OIDC_STATE_COOKIE] !== state) {
        return reply.code(400).send({ error: 'Invalid or expired state' })
      }
      reply.clearCookie(OIDC_STATE_COOKIE, { path: '/' })

      try {
        const { getRedisClient } = await import('@termless/auth')
        const redis = await getRedisClient(redisUrl)
        const stored = await redis.get(`termless:oidc:${state}`)
        if (!stored) return await reply.code(400).send({ error: 'Invalid or expired state' })
        await redis.del(`termless:oidc:${state}`)

        const storedData = JSON.parse(stored) as {
          codeVerifier: string
          nonce: string
        }

        const oidc = await import('openid-client')
        const config = await oidc.discovery(
          new URL(issuerUrl),
          clientId,
          undefined,
          oidc.ClientSecretPost(process.env.OIDC_CLIENT_SECRET ?? ''),
        )

        const currentUrl = new URL(
          `${redirectUri}?${new URLSearchParams(query as Record<string, string>)}`,
        )
        const tokenResponse = await oidc.authorizationCodeGrant(config, currentUrl, {
          expectedState: state,
          pkceCodeVerifier: storedData.codeVerifier,
          expectedNonce: storedData.nonce,
        })

        const claims = tokenResponse.claims()
        if (!claims) return await reply.code(400).send({ error: 'No OIDC claims' })
        const user = await findOrCreateOidcUser(fastify, claims)
        if (!user) {
          authAttemptsTotal.inc({ mode: 'oidc', result: 'failure' })
          return await reply
            .code(403)
            .send({ error: 'Account cannot be linked: email is unverified or already in use' })
        }

        await startSession(request, reply, redisUrl, user)

        authAttemptsTotal.inc({ mode: 'oidc', result: 'success' })
        void fastify.audit(user.id, 'auth.login', { mode: 'oidc' }, request.ip)
        void triggerWebhook(fastify, 'auth.login', { userId: user.id }, user.id)

        const frontendUrl = process.env.FRONTEND_URL ?? '/'
        return await reply.redirect(frontendUrl)
      } catch (error) {
        request.log.warn({ error }, 'OIDC callback failed')
        authAttemptsTotal.inc({ mode: 'oidc', result: 'failure' })
        return reply.code(500).send({ error: 'OIDC callback failed' })
      }
    },
  )

  // Voluntary TOTP enrolment for a logged-in user
  fastify.post(
    '/auth/totp/setup',
    {
      schema: {
        tags: ['auth'],
        description: 'Generate TOTP secret for 2FA setup',
      },
    },
    async (request, reply) => {
      if (!request.user || !redisUrl) return reply.code(401).send({ error: 'Not authenticated' })

      const dbUser = await fastify.prisma.user.findUnique({ where: { id: request.user.id } })
      if (!dbUser) return reply.code(404).send({ error: 'User not found' })
      if (dbUser.totpVerified) return { message: 'TOTP already set up' }

      return pendingTotp(redisUrl, dbUser)
    },
  )

  fastify.post(
    '/auth/totp/verify',
    {
      schema: {
        body: totpSetupSchema,
        tags: ['auth'],
        description: 'Verify TOTP code and enable 2FA',
      },
      config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
    },
    async (request, reply) => {
      if (!request.user || !redisUrl) return reply.code(401).send({ error: 'Not authenticated' })

      const { totpCode } = totpSetupSchema.parse(request.body)
      if (!(await confirmTotp(fastify, redisUrl, request.user.id, totpCode))) {
        return reply.code(401).send({ error: 'Invalid TOTP code or setup expired' })
      }
      return { ok: true }
    },
  )
}
