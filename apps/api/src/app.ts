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

import { createAuth } from './auth/better-auth.js'
import type { BetterAuthOptions } from 'better-auth'
import cors from '@fastify/cors'
import rateLimit from '@fastify/rate-limit'
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from '@fastify/type-provider-zod'
import websocket from '@fastify/websocket'
import Fastify from 'fastify'
import { ZodError } from 'zod'
import type { PrismaClient } from '@prisma/client'
import type { FastifyServerOptions } from 'fastify'
import { trace } from '@opentelemetry/api'
import { RunnerError } from './lib/runner.js'
import { register as registerAudit } from './plugins/audit.js'
import { register as registerAuth } from './plugins/auth.js'
import { register as registerHelmet } from './plugins/helmet.js'
import { register as registerMetrics } from './plugins/metrics.js'
import { register as registerOpenapi } from './plugins/openapi.js'
import { register as registerRbac } from './plugins/rbac.js'
import { registerAdminRoutes } from './routes/admin/index.js'
import { registerAuthRoutes } from './routes/auth/index.js'
import { registerInviteRoutes } from './routes/invite/index.js'
import { registerPreferencesRoutes } from './routes/preferences/index.js'
import { registerToolRoutes } from './routes/tool-versions/index.js'
import { registerRecordingRoutes } from './routes/recordings/index.js'
import { registerSessionRoutes } from './routes/sessions/index.js'
import { registerShareRoutes } from './routes/share/index.js'
import { registerSnippetRoutes } from './routes/snippets/index.js'
import { registerSystemRoutes } from './routes/system/index.js'
import { registerTokenRoutes } from './routes/tokens/index.js'
import { registerNotificationRoutes } from './routes/events/index.js'
import { registerEnvVariableRoutes } from './routes/env-vars/index.js'
import { registerTaskRoutes } from './routes/tasks/index.js'
import { registerWorkspaceRoutes } from './routes/workspaces/index.js'
import { registerTemplateRoutes } from './routes/templates/index.js'
import { registerWebhookRoutes } from './routes/webhooks/index.js'
import { registerShareWs } from './ws/share-viewer.js'
import { registerTerminalWs } from './ws/terminal.js'

export async function buildApp(
  prisma: PrismaClient,
  logger: FastifyServerOptions['logger'] = false,
  /** Tests replace the Prisma adapter of better-auth */
  database?: BetterAuthOptions['database'],
) {
  const fastify = Fastify({
    logger,
    trustProxy: process.env.TRUST_PROXY ?? false,
    // Event streams never go idle: without this, close() waits for them forever
    forceCloseConnections: true,
  }).withTypeProvider<ZodTypeProvider>()
  fastify.setValidatorCompiler(validatorCompiler)
  fastify.setSerializerCompiler(serializerCompiler)

  fastify.decorate('prisma', prisma)
  fastify.decorate('auth', createAuth(prisma, database))

  await fastify.register(cors, {
    origin: process.env.NODE_ENV === 'production' ? (process.env.API_PUBLIC_URL ?? false) : true,
    credentials: true,
  })

  await fastify.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    ban: 3,
  })

  // ws accepts 100 MiB messages by default; terminal input and pastes are far smaller
  await fastify.register(websocket, { options: { maxPayload: 1024 * 1024 } })

  fastify.setErrorHandler((error, _request, reply) => {
    // Bodies are validated by route.schema; handlers may still parse other input
    if (hasZodFastifySchemaValidationErrors(error)) {
      return reply.code(400).send({ error: 'Invalid request', issues: error.validation })
    }
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: 'Invalid request', issues: error.issues })
    }
    if (error instanceof RunnerError) {
      return reply.code(error.statusCode).send({ error: error.message })
    }
    return reply.send(error)
  })

  await registerHelmet(fastify)
  await registerOpenapi(fastify)
  await registerMetrics(fastify)
  await registerAuth(fastify)
  await registerRbac(fastify)
  await registerAudit(fastify)

  fastify.addHook('onRequest', async (request) => {
    const span = trace.getActiveSpan()
    if (span && request.user) {
      /* eslint-disable @typescript-eslint/naming-convention -- OTel custom attributes */
      span.setAttributes({
        'termless.user.id': request.user.id,
        'termless.user.role': request.user.role,
      })
      /* eslint-enable @typescript-eslint/naming-convention */
    }
  })

  await registerSystemRoutes(fastify)
  await registerNotificationRoutes(fastify)
  await registerAuthRoutes(fastify)
  await registerTokenRoutes(fastify)
  await registerEnvVariableRoutes(fastify)
  await registerSessionRoutes(fastify)
  await registerWorkspaceRoutes(fastify)
  await registerTaskRoutes(fastify)
  await registerPreferencesRoutes(fastify)
  await registerToolRoutes(fastify)
  await registerSnippetRoutes(fastify)
  await registerShareRoutes(fastify)
  await registerInviteRoutes(fastify)
  await registerRecordingRoutes(fastify)
  await registerAdminRoutes(fastify)
  await registerTemplateRoutes(fastify)
  await registerWebhookRoutes(fastify)
  await registerTerminalWs(fastify)
  await registerShareWs(fastify)

  return fastify
}
