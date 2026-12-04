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

import { eventBus } from './event-bus.js'
import { runner, RunnerError, userEnvironment } from './runner.js'

import type { Task } from '@prisma/client'
import type { FastifyInstance } from 'fastify'

const CHECK_MS = 5000

export const taskPath = (task: Pick<Task, 'userId' | 'id'>) =>
  `/users/${task.userId}/tasks/${task.id}`

interface Report {
  state: 'running' | 'finished' | 'lost'
  exitCode?: number
  output?: string
  diff?: string
}

async function close(fastify: FastifyInstance, task: Task, data: Partial<Task>) {
  // Only a task still running: one deleted or already closed stays as it is
  const { count } = await fastify.prisma.task.updateMany({
    where: { id: task.id, status: 'running' },
    data: { ...data, finishedAt: new Date() },
  })
  if (count === 0) return
  eventBus.publish(task.userId, {
    type: data.status === 'done' ? 'task.done' : 'task.failed',
    timestamp: new Date().toISOString(),
    data: { taskId: task.id },
  })
}

async function collect(fastify: FastifyInstance, task: Task) {
  const report = await runner<Report>('GET', taskPath(task), undefined, 30_000)
  if (report.state === 'running') return
  if (report.state === 'lost') {
    await close(fastify, task, {
      status: 'failed',
      result: 'The terminal container stopped before the task finished.',
    })
    return
  }
  const timedOut = report.exitCode === 124 ? '\n\nStopped after one hour.' : ''
  await close(fastify, task, {
    status: report.exitCode === 0 ? 'done' : 'failed',
    result: `${report.output ?? ''}${timedOut}`,
    diff: report.diff ?? '',
  })
  // The record has everything: a failure here only leaves files behind
  await runner('DELETE', taskPath(task)).catch((error: unknown) => {
    fastify.log.warn({ error, taskId: task.id }, 'Task files were not removed')
  })
}

async function start(fastify: FastifyInstance, task: Task) {
  const claimed = await fastify.prisma.task.updateMany({
    where: { id: task.id, status: 'queued' },
    data: { status: 'running', startedAt: new Date() },
  })
  if (claimed.count === 0) return
  try {
    await runner('PUT', taskPath(task), {
      tool: task.tool,
      prompt: task.prompt,
      directory: task.directory,
      mode: task.mode,
      ...(task.conversation ? { conversation: task.conversation, resumes: task.resumes } : {}),
      ...(await userEnvironment(fastify, task.userId)),
    })
  } catch (error) {
    // A runner that is restarting is no verdict on the task: it waits its turn again
    if (error instanceof RunnerError && error.statusCode === 502) {
      await fastify.prisma.task.updateMany({
        where: { id: task.id, status: 'running' },
        data: { status: 'queued', startedAt: null },
      })
      throw error
    }
    await close(fastify, task, { status: 'failed', result: (error as Error).message })
  }
}

/** Collects finished tasks, then starts the oldest waiting one of every user who has none running. */
export async function runTaskQueue(fastify: FastifyInstance) {
  const open = await fastify.prisma.task.findMany({
    where: { status: { in: ['queued', 'running'] } },
    orderBy: { createdAt: 'asc' },
  })
  const attempt = (task: Task, step: () => Promise<void>) =>
    step().catch((error: unknown) => {
      fastify.log.warn({ error, taskId: task.id }, 'Task step failed, trying again')
    })
  for (const task of open.filter((t) => t.status === 'running')) {
    await attempt(task, () => collect(fastify, task))
  }
  const busy = await fastify.prisma.task.findMany({
    where: { status: 'running' },
    select: { userId: true },
  })
  const taken = new Set(busy.map((t) => t.userId))
  for (const task of open.filter((t) => t.status === 'queued')) {
    if (taken.has(task.userId)) continue
    taken.add(task.userId)
    await attempt(task, () => start(fastify, task))
  }
}

export function scheduleTaskQueue(fastify: FastifyInstance): void {
  let working = false
  const timer = setInterval(() => {
    // A slow round (a container being created) must not overlap the next
    if (working) return
    working = true
    runTaskQueue(fastify)
      .catch((error: unknown) => {
        fastify.log.error({ error }, 'Task queue failed')
      })
      .finally(() => {
        working = false
      })
  }, CHECK_MS)
  fastify.addHook('onClose', () => {
    clearInterval(timer)
  })
}
