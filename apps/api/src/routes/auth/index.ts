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
import { authAttemptsTotal, changePasswordSchema, loginSchema } from '@termless/shared'

import { hasPassword } from '../../auth/accounts.js'
import {
  authHeaders,
  burnCode,
  openSession,
  profileOf,
  sendCookies,
  unlessRefused,
  withCookies,
} from '../../auth/http.js'
import { eventBus } from '../../lib/event-bus.js'
import { triggerWebhook } from '../webhooks/index.js'
import { registerTotpRoutes } from './totp.js'

import type { User } from '@prisma/client'
import type { FastifyInstance, FastifyRequest } from 'fastify'

const AUTH_LOGIN_ACTION = 'auth.login'
const OIDC_STATE_COOKIE = 'termless_oidc_state'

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

/** Addresses or "@domain" entries that may get an account at their first SSO login. */
function mayRegister(email: string): boolean {
  const entries = (process.env.OIDC_ALLOWED_EMAILS ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
  const address = email.toLowerCase()
  return entries.some((entry) =>
    entry.startsWith('@') ? address.endsWith(entry) : address === entry,
  )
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
    // Any Google account passes the provider: who gets a terminal here is listed explicitly
    if (!mayRegister(email)) return null
    const displayName = typeof claims.name === 'string' ? claims.name : email
    return fastify.prisma.user.create({
      data: { email, displayName, role: 'DEVELOPER', ...identity },
    })
  }
  if (existing.oidcSubject || (await hasPassword(fastify.prisma, existing.id))) return null
  return fastify.prisma.user.update({ where: { id: existing.id }, data: identity })
}

export async function registerAuthRoutes(fastify: FastifyInstance) {
  const redisUrl = process.env.REDIS_URL

  fastify.get(
    '/auth/config',
    { schema: { tags: ['auth'], description: 'Available login methods' } },
    async () => ({ oidc: !!(process.env.OIDC_ISSUER_URL && process.env.OIDC_CLIENT_ID) }),
  )

  const { auth } = fastify

  /** The second step of a login: an authenticator code or a backup code. */
  async function secondFactor(headers: Headers, email: string, code: string) {
    if (!/^\d{6}$/.test(code)) {
      return unlessRefused(
        auth.api.verifyBackupCode({ body: { code }, headers, returnHeaders: true }),
      )
    }
    if (!redisUrl || !(await burnCode(redisUrl, email, code))) return null
    return unlessRefused(auth.api.verifyTOTP({ body: { code }, headers, returnHeaders: true }))
  }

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
      const fail = (payload: Record<string, unknown>) => {
        authAttemptsTotal.inc({ mode: 'local', result: 'failure' })
        return reply.code(401).send(payload)
      }

      const headers = authHeaders(request)
      headers.delete('cookie')
      headers.delete('authorization')
      const first = await unlessRefused(
        auth.api.signInEmail({
          body: { email: body.email, password: body.password },
          headers,
          returnHeaders: true,
        }),
      )
      if (!first) return fail({ error: 'Invalid credentials' })

      let entered: { headers: Headers; token: string; userId: string }
      if ('twoFactorRedirect' in first.response) {
        if (!body.totpCode) return fail({ error: 'TOTP code required', code: 'TOTP_REQUIRED' })
        const pending = withCookies(headers, first.headers)
        const second = await secondFactor(pending, body.email.toLowerCase(), body.totpCode)
        const token = second?.response.token
        if (!second || !token) return fail({ error: 'Invalid TOTP code', code: 'TOTP_REQUIRED' })
        entered = { headers: second.headers, token, userId: second.response.user.id }
      } else {
        const { token, user } = first.response
        entered = { headers: first.headers, token, userId: user.id }
      }

      const user = await fastify.prisma.user.findUnique({ where: { id: entered.userId } })
      if (!user) return fail({ error: 'Invalid credentials' })
      sendCookies(reply, entered.headers)

      authAttemptsTotal.inc({ mode: 'local', result: 'success' })
      void fastify.audit(user.id, AUTH_LOGIN_ACTION, undefined, request.ip)
      void triggerWebhook(fastify, AUTH_LOGIN_ACTION, { userId: user.id }, user.id)
      eventBus.publish(user.id, {
        type: AUTH_LOGIN_ACTION,
        timestamp: new Date().toISOString(),
        data: { userId: user.id },
      })

      return { token: entered.token, user: profileOf(user) }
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
      if (!request.user || !request.loginId) {
        return reply.code(401).send({ error: 'Not authenticated' })
      }
      const body = changePasswordSchema.parse(request.body)
      if (body.newPassword === body.currentPassword) {
        return reply.code(400).send({ error: 'The new password must differ from the current one' })
      }
      // Every other login, and every terminal opened with it, ends here
      const changed = await unlessRefused(
        auth.api.changePassword({
          body: { ...body, revokeOtherSessions: true },
          headers: authHeaders(request),
          returnHeaders: true,
        }),
      )
      const token = changed?.response.token
      if (!changed || !token) return reply.code(400).send({ error: 'Current password is wrong' })

      const updated = await fastify.prisma.user.update({
        where: { id: request.user.id },
        data: { mustChangePassword: false },
      })
      sendCookies(reply, changed.headers)
      void fastify.audit(updated.id, 'auth.password.change', undefined, request.ip)
      return { token, user: profileOf(updated) }
    },
  )

  fastify.post(
    '/auth/logout',
    {
      schema: { tags: ['auth'], description: 'Destroy session' },
    },
    async (request, reply) => {
      const left = await unlessRefused(
        auth.api.signOut({ headers: authHeaders(request), returnHeaders: true }),
      )
      if (left) sendCookies(reply, left.headers)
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

        const { cookie } = await openSession(auth, user.id)
        void reply.header('set-cookie', cookie)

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

  await registerTotpRoutes(fastify)
}
