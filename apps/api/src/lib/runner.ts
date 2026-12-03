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

import { decryptEnvVariable, parseEnvList } from '@termless/shared'
import WebSocket from 'ws'

import type { Role, Session } from '@prisma/client'
import type { FastifyInstance } from 'fastify'

const runnerUrl = () => process.env.RUNNER_URL ?? 'http://localhost:3001'
const authorization = () => `Bearer ${process.env.RUNNER_TOKEN ?? ''}`

export class RunnerError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export async function runner<T = { ok: boolean }>(
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
  timeoutMs = 180_000,
): Promise<T> {
  const response = await fetch(`${runnerUrl()}${path}`, {
    method,
    headers: {
      authorization: authorization(),
      // eslint-disable-next-line @typescript-eslint/naming-convention -- HTTP header
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(timeoutMs),
  }).catch(() => {
    throw new RunnerError(502, 'Terminal runner is unavailable')
  })
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) {
    // 401 from the runner is our misconfiguration, never the user's session
    const status = response.status === 401 ? 502 : response.status
    throw new RunnerError(status, payload.error ?? 'Terminal runner error')
  }
  return payload
}

export const sessionPath = (session: Pick<Session, 'userId' | 'tmuxSession'>) =>
  `/users/${session.userId}/sessions/${session.tmuxSession}`

/** Roles allowed to install system packages inside their own container. */
export const containerProfile = (role: Role) =>
  role === 'OPERATOR' || role === 'ADMIN' ? 'packages' : 'base'

/** What a program started for this user gets: their variables and the profile of their role. */
export async function userEnvironment(fastify: FastifyInstance, userId: string) {
  // The owner's current role from the database: viewers and invitees attach to others' sessions
  const owner = await fastify.prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  })
  const variables = await fastify.prisma.userEnvVar.findMany({ where: { userId } })
  return {
    env: Object.fromEntries(variables.map((v) => [v.name, decryptEnvVariable(v.encryptedVal)])),
    profile: containerProfile(owner?.role ?? 'VIEWER'),
  }
}

/** Idempotent: creates the container and tmux session again after a restart of either. */
export async function ensureTerminal(fastify: FastifyInstance, session: Session): Promise<void> {
  const { env, profile } = await userEnvironment(fastify, session.userId)
  await runner('PUT', sessionPath(session), {
    tool: session.tool,
    // The template's own variables win over the user's general ones
    env: { ...env, ...parseEnvList(session.envVars ?? '') },
    profile,
    ...(session.workspace ? { workspace: session.workspace } : {}),
  })
}

export function attachTerminal(session: Session, options: { readonly?: boolean } = {}): WebSocket {
  const url = `${runnerUrl().replace(/^http/, 'ws')}${sessionPath(session)}/attach`
  return new WebSocket(`${url}?readonly=${options.readonly ? '1' : '0'}`, {
    headers: { authorization: authorization() },
  })
}
