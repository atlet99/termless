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

import cookie from '@fastify/cookie'
import crypto from 'node:crypto'
import type { AuthenticatedUser } from '@termless/shared'
import fp from 'fastify-plugin'
import { authHeaders, profileOf, sendCookies } from '../auth/http.js'
import type { FastifyRequest } from 'fastify'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Browsers always send Origin on cross-site writes and WebSocket upgrades; CLI clients send none. */
function isForeignOrigin(request: FastifyRequest): boolean {
  const { origin, upgrade } = request.headers
  if (!origin || (SAFE_METHODS.has(request.method) && upgrade !== 'websocket')) return false
  if (!URL.canParse(origin)) return true
  const trusted = [process.env.API_PUBLIC_URL, process.env.FRONTEND_URL]
    .filter((url): url is string => !!url && URL.canParse(url))
    .map((url) => new URL(url).host)
  return ![request.host, ...trusted].includes(new URL(origin).host)
}

export const register = fp(async (fastify) => {
  await fastify.register(cookie)

  fastify.decorateRequest('user', undefined as unknown as AuthenticatedUser)

  fastify.addHook('onRequest', async (request, reply) => {
    if (isForeignOrigin(request)) {
      return reply.code(403).send({ error: 'Forbidden origin' })
    }
    const authHeader = request.headers.authorization

    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7)

      // Check API token first
      if (token.startsWith('ttls_')) {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
        const apiToken = await fastify.prisma.apiToken.findUnique({
          where: { tokenHash },
          include: { user: true },
        })

        if (apiToken && (!apiToken.expiresAt || apiToken.expiresAt > new Date())) {
          const user: AuthenticatedUser = {
            id: apiToken.user.id,
            email: apiToken.user.email,
            displayName: apiToken.user.displayName ?? null,
            role: apiToken.user.role,
            ...(apiToken.user.mustChangePassword && { mustChangePassword: true }),
          }
          request.user = user

          // Update last used asynchronously
          fastify.prisma.apiToken
            .update({ where: { tokenHash }, data: { lastUsed: new Date() } })
            .catch((error: unknown) => {
              request.log.warn({ error }, 'Failed to record API token use')
            })
          return
        }
      }
    }

    if (!authHeader && !request.headers.cookie?.includes('session_token')) return
    const found = await fastify.auth.api.getSession({
      headers: authHeaders(request),
      returnHeaders: true,
    })
    if (!found.response) return
    // A refreshed login comes with a new cookie
    sendCookies(reply, found.headers)
    Object.assign(request, {
      user: profileOf(found.response.user),
      loginId: found.response.session.id,
    })
  })

  // Enforced here, not by the page: with a default password only /auth/ works
  fastify.addHook('onRequest', async (request, reply) => {
    if (!request.user?.mustChangePassword) return
    if (!/^\/(api|ws)\//.test(request.routeOptions.url ?? '')) return
    return reply
      .code(403)
      .send({ error: 'Password change required', code: 'PASSWORD_CHANGE_REQUIRED' })
  })
})
