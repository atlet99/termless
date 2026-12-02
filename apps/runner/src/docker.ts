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

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const IMAGE = process.env.WORKSPACE_IMAGE ?? 'termless-workspace:latest'
const NETWORK = process.env.WORKSPACE_NETWORK ?? 'termless_workspaces'
const DISK_QUOTA_MB = Number(process.env.DISK_QUOTA_MB) || 1024
export const HOME = '/home/node'

export type Tool = 'BASH' | 'CLAUDE' | 'OPENCODE'

// The shell stays after the tool exits, so the session and its scrollback survive
const TOOL_COMMANDS: Record<Tool, string[]> = {
  BASH: ['bash', '-l'],
  CLAUDE: ['bash', '-lc', 'claude; exec bash -l'],
  OPENCODE: ['bash', '-lc', 'opencode; exec bash -l'],
}

export class RunnerError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export const containerName = (userId: string) => `termless-user-${userId}`

export function containerRunCommand(userId: string): string[] {
  return [
    'run',
    '--detach',
    '--init',
    '--name',
    containerName(userId),
    '--hostname',
    'termless',
    '--label',
    `termless.user=${userId}`,
    '--restart',
    'unless-stopped',
    '--user',
    'node',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--memory',
    process.env.WORKSPACE_MEMORY ?? '2g',
    '--cpus',
    process.env.WORKSPACE_CPUS ?? '2',
    '--pids-limit',
    process.env.WORKSPACE_PIDS ?? '512',
    '--network',
    NETWORK,
    '--volume',
    `termless-home-${userId}:${HOME}`,
    IMAGE,
    'sleep',
    'infinity',
  ]
}

/** Errors carry only docker's stderr: the command line may contain the user's secrets. */
async function docker(arguments_: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync('docker', arguments_, {
      maxBuffer: 4 * 1024 * 1024,
      timeout: 120_000,
    })
    return stdout
  } catch (error) {
    const { stderr } = error as { stderr?: string }
    throw new RunnerError(502, stderr?.trim() || 'docker command failed')
  }
}

const succeeds = (arguments_: string[]) =>
  docker(arguments_).then(
    () => true,
    () => false,
  )

export const exec = (userId: string, arguments_: string[]) =>
  docker(['exec', containerName(userId), ...arguments_])

async function ensureNetwork(): Promise<void> {
  if (await succeeds(['network', 'inspect', NETWORK])) return
  // Containers of different users must not reach each other
  const created = await succeeds([
    'network',
    'create',
    '--opt',
    'com.docker.network.bridge.enable_icc=false',
    NETWORK,
  ])
  if (!created) await docker(['network', 'inspect', NETWORK])
}

export async function ensureContainer(userId: string): Promise<void> {
  const name = containerName(userId)
  if (await succeeds(['container', 'inspect', name])) {
    await docker(['start', name])
    return
  }
  await ensureNetwork()
  // A parallel request may have created it first
  await docker(containerRunCommand(userId)).catch(async (error: unknown) => {
    if (!(await succeeds(['start', name]))) throw error
  })
}

const hasSession = (userId: string, name: string) =>
  succeeds(['exec', containerName(userId), 'tmux', 'has-session', '-t', `=${name}`])

export interface SessionSpec {
  tool: Tool
  env: Record<string, string>
  workspace?: string | undefined
}

export async function ensureSession(userId: string, name: string, spec: SessionSpec) {
  await ensureContainer(userId)
  if (await hasSession(userId, name)) return

  const usage = await exec(userId, ['du', '-sm', HOME])
  if (Number.parseInt(usage, 10) >= DISK_QUOTA_MB) {
    throw new RunnerError(507, 'Disk quota exceeded')
  }

  const directory = spec.workspace ? `${HOME}/${spec.workspace}` : HOME
  await exec(userId, ['mkdir', '-p', directory])
  // shortcut: env values are visible in the process list inside the user's own container and to
  // host root; switch to an env file if other users ever share a container
  const environment = Object.entries(spec.env).flatMap(([key, value]) => ['-e', `${key}=${value}`])
  await exec(userId, [
    'tmux',
    'new-session',
    '-d',
    '-s',
    name,
    '-c',
    directory,
    ...environment,
    ...TOOL_COMMANDS[spec.tool],
  ]).catch(async (error: unknown) => {
    if (!(await hasSession(userId, name))) throw error
  })
}

export async function killSession(userId: string, name: string): Promise<void> {
  if (await hasSession(userId, name)) await exec(userId, ['tmux', 'kill-session', '-t', `=${name}`])
}

export async function sendCommand(userId: string, name: string, command: string): Promise<void> {
  await exec(userId, ['tmux', 'send-keys', '-t', `=${name}:`, '-l', '--', command])
  await exec(userId, ['tmux', 'send-keys', '-t', `=${name}:`, 'Enter'])
}

export async function createWorkspace(userId: string, workspace: string, cloneUrl?: string) {
  await ensureContainer(userId)
  const directory = `${HOME}/${workspace}`
  await exec(
    userId,
    cloneUrl ? ['git', 'clone', '--', cloneUrl, directory] : ['mkdir', '-p', directory],
  )
}

export async function gitStatus(userId: string, workspace: string) {
  await ensureContainer(userId)
  const git = ['git', '-C', `${HOME}/${workspace}`]
  try {
    const branch = await exec(userId, [...git, 'branch', '--show-current'])
    const status = await exec(userId, [...git, 'status', '--porcelain'])
    return { branch: branch.trim(), changedFiles: status.split('\n').filter(Boolean).length }
  } catch {
    return { branch: '', changedFiles: 0 }
  }
}

export async function listFiles(userId: string, workspace: string) {
  await ensureContainer(userId)
  const output = await exec(userId, [
    'find',
    `${HOME}/${workspace}`,
    '-mindepth',
    '1',
    '-maxdepth',
    '2',
    '-not',
    '-path',
    '*/node_modules/*',
    '-not',
    '-path',
    '*/.git/*',
    '-printf',
    String.raw`%y %P\n`,
  ])
  return output
    .split('\n')
    .filter(Boolean)
    .map((line) => ({ path: line.slice(2), type: line.startsWith('d') ? 'dir' : 'file' }))
}
