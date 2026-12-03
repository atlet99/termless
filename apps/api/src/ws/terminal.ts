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
import { hasRole, terminalConnectionsTotal, terminalDuration } from '@termless/shared'

import { bridge } from '../lib/bridge.js'
import { eventBus } from '../lib/event-bus.js'
import { parseResize, startRecording } from '../lib/recording.js'
import { attachTerminal, ensureTerminal } from '../lib/runner.js'
import { closeWhenLoggedOut, closeWhenRevoked, linkKey } from '../lib/share-links.js'
import { triggerWebhook } from '../routes/webhooks/index.js'

import type { Recording, TerminalSize } from '../lib/recording.js'
import type { Session } from '@prisma/client'
import type { Role } from '@termless/shared'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { WebSocket } from 'ws'

/** Not even ADMIN joins another user's terminal without the owner's invite. */
async function hasInvite(
  sessionId: string,
  role: Role,
  inviteToken: string | undefined,
): Promise<boolean> {
  const redisUrl = process.env.REDIS_URL
  if (!inviteToken || !redisUrl || !hasRole(role, 'DEVELOPER')) return false

  const client = await getRedisClient(redisUrl)
  const inviteData = await client.get(linkKey('invite', inviteToken))
  if (!inviteData) return false

  const invite = JSON.parse(inviteData) as { sessionId: string }
  return invite.sessionId === sessionId
}

async function saveRecording(
  fastify: FastifyInstance,
  recording: Recording,
  session: Session,
  ip: string,
) {
  const { duration, sizeBytes } = await recording.stop()
  const { userId, id: sessionId } = session
  const data = {
    userId,
    title: session.name ?? session.tool,
    filePath: recording.filePath,
    duration,
    sizeBytes,
  }
  // Closing a session ends the recording: the session row may already be gone
  await fastify.prisma.recording
    .create({ data: { ...data, sessionId } })
    .catch(() => fastify.prisma.recording.create({ data }))
  void fastify.audit(userId, 'recording.stop', { sessionId, duration }, ip)
  void triggerWebhook(fastify, 'recording.completed', { sessionId, duration, sizeBytes }, userId)
  eventBus.publish(userId, {
    type: 'recording.completed',
    timestamp: new Date().toISOString(),
    data: { sessionId, duration, sizeBytes },
  })
}

const unsaved = new Set<Promise<void>>()

/** Resolves once every recording that was started has been stored. */
export const recordingsSaved = async () => {
  await Promise.all(unsaved)
}

/** Registered at the start of a recording, so that a shutdown cannot overtake the close event. */
function saveOnClose(
  fastify: FastifyInstance,
  socket: WebSocket,
  recording: Recording,
  session: Session,
  ip: string,
) {
  const saved = new Promise<void>((resolve) => socket.once('close', () => resolve()))
    .then(() => saveRecording(fastify, recording, session, ip))
    .catch((error: unknown) => {
      fastify.log.error({ error, sessionId: session.id }, 'Failed to save recording')
    })
  unsaved.add(saved)
  void saved.finally(() => unsaved.delete(saved))
}

async function handleTerminal(
  fastify: FastifyInstance,
  socket: WebSocket,
  request: FastifyRequest,
) {
  let recording: Recording | null = null
  let size: TerminalSize = { cols: 80, rows: 24 }
  const pipe = bridge(socket, (data, isBinary) => {
    const next = isBinary ? undefined : parseResize(data)
    if (next) {
      size = next
      recording?.resize(next)
    }
    return true
  })
  const user = request.user
  if (!user) {
    socket.close(4001, 'Unauthorized')
    return
  }

  const { sessionId } = request.params as { sessionId: string }
  const query = request.query as { inviteToken?: string; record?: string }
  const session = await fastify.prisma.session.findUnique({ where: { id: sessionId } })
  if (!session) {
    socket.close(4004, 'Session not found')
    return
  }

  if (request.loginId) closeWhenLoggedOut(socket, fastify.prisma, request.loginId)
  const isOwner = session.userId === user.id
  if (!isOwner) {
    if (!(await hasInvite(sessionId, user.role, query.inviteToken))) {
      socket.close(4003, 'Forbidden')
      return
    }
    const redisUrl = process.env.REDIS_URL ?? ''
    closeWhenRevoked(socket, redisUrl, linkKey('invite', query.inviteToken ?? ''))
  }

  try {
    await ensureTerminal(fastify, session)
  } catch (error) {
    request.log.error({ error, sessionId }, 'Terminal is not available')
    socket.close(1011, 'Terminal is not available')
    return
  }
  if (socket.readyState !== socket.OPEN) return

  if (query.record === 'true' && isOwner) {
    recording = startRecording(user.id, sessionId, size)
    saveOnClose(fastify, socket, recording, session, request.ip)
    void fastify.audit(user.id, 'recording.start', { sessionId }, request.ip)
  }

  const touch = () => {
    fastify.prisma.session
      .update({ where: { id: sessionId }, data: { lastSeenAt: new Date() } })
      .catch(() => {
        // the session may have been deleted meanwhile
      })
  }
  touch()
  // While somebody is connected the terminal is in use, even without a keystroke
  const alive = setInterval(touch, 5 * 60 * 1000)
  terminalConnectionsTotal.inc({ tool: session.tool })
  const connectionStart = Date.now()
  socket.on('close', () => {
    clearInterval(alive)
    terminalDuration.observe({ tool: session.tool }, (Date.now() - connectionStart) / 1000)
    touch()
  })

  pipe.connect(attachTerminal(session), (data) => {
    recording?.write(data)
  })
}

export async function registerTerminalWs(fastify: FastifyInstance) {
  fastify.get('/ws/terminal/:sessionId', { websocket: true }, (socket: WebSocket, request) => {
    handleTerminal(fastify, socket, request).catch((error: unknown) => {
      request.log.error({ error }, 'Terminal connection failed')
      socket.close(1011, 'Internal error')
    })
  })
}
