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
import { randomInt } from 'node:crypto'
import { request } from 'node:http'
import { availableParallelism } from 'node:os'
import { promisify } from 'node:util'

import { serialized } from './lock.js'
import { ACTIVITY_FORMAT, parseActivity, type Activity } from './activity.js'
import { parseFolders } from './folders.js'
import {
  cleanOutput,
  TASK_SCRIPT,
  taskDirectory,
  taskSession,
  type TaskReport,
  type TaskSpec,
} from './task.js'
import { scrollbackFile, sessionCommand, SNAPSHOT_SCRIPT, type Tool } from './recovery.js'

const execFileAsync = promisify(execFile)

const IMAGE = process.env.WORKSPACE_IMAGE ?? 'termless-workspace:latest'
const NETWORK = process.env.WORKSPACE_NETWORK ?? 'termless_workspaces'
const DISK_QUOTA_MB = Number(process.env.DISK_QUOTA_MB) || 2048
const SUBNET_PREFIX = process.env.WORKSPACE_SUBNET_PREFIX ?? '10.213'
// eslint-disable-next-line sonarjs/no-clear-text-protocols -- forward proxy on a private network
const PROXY_URL = 'http://egress:3128'
export const HOME = '/home/node'

export type Profile = 'base' | 'packages'

// What apt and dpkg need as root inside the container; sudo there is full root of that container
const PACKAGE_CAPABILITIES = [
  'AUDIT_WRITE',
  'CHOWN',
  'DAC_OVERRIDE',
  'FOWNER',
  'FSETID',
  'KILL',
  'SETFCAP',
  'SETGID',
  'SETUID',
]

export class RunnerError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export const containerName = (userId: string) => `termless-user-${userId}`

/** With an egress proxy every user gets a private network, so containers cannot see each other. */
const networkName = (userId: string) =>
  process.env.EGRESS_CONTAINER ? `${NETWORK}-${userId}` : NETWORK

// Containers whose label differs are recreated: a new profile, network layout or runtime
const containerSpec = (userId: string, profile: Profile) =>
  [
    profile,
    networkName(userId),
    ...(process.env.EGRESS_CONTAINER ? ['pinned'] : []),
    ...(process.env.WORKSPACE_RUNTIME ? [process.env.WORKSPACE_RUNTIME] : []),
  ].join(':')

/**
 * The proxy takes the last host address of each user network. gVisor cannot use Docker's embedded
 * DNS, so containers find the proxy through /etc/hosts.
 */
export function proxyAddress(subnet: string): string {
  const [base = '', prefix] = subnet.split('/')
  const parts = base.split('.').map(Number)
  const size = 2 ** (32 - Number(prefix))
  if (parts.length !== 4 || !(size >= 8 && size <= 256)) {
    throw new RunnerError(500, `Unsupported user network ${subnet}`)
  }
  parts[3] = (parts[3] ?? 0) + size - 2
  return parts.join('.')
}

/**
 * Fixed like the address: gVisor keeps the proxy's previous MAC after a recreation, so the first
 * request of every running terminal would time out.
 */
export function proxyMac(address: string): string {
  const octets = address.split('.').map((part) => Number(part).toString(16).padStart(2, '0'))
  return ['02', '42', ...octets].join(':')
}

function profileArguments(profile: Profile): string[] {
  // setuid binaries, including sudo, work only in the packages profile
  if (profile === 'base') return ['--security-opt', 'no-new-privileges']
  return PACKAGE_CAPABILITIES.flatMap((capability) => ['--cap-add', capability])
}

function proxyArguments(): string[] {
  if (!process.env.EGRESS_CONTAINER) return []
  const variables = {
    HTTP_PROXY: PROXY_URL,
    HTTPS_PROXY: PROXY_URL,
    NO_PROXY: 'localhost,127.0.0.1',
  }
  return [
    ...Object.entries(variables).flatMap(([key, value]) => [
      '--env',
      `${key}=${value}`,
      '--env',
      `${key.toLowerCase()}=${value}`,
    ]),
    // Node's fetch ignores proxy variables without this
    '--env',
    'NODE_USE_ENV_PROXY=1',
  ]
}

export function containerRunCommand(
  userId: string,
  profile: Profile = 'base',
  proxyIp?: string,
): string[] {
  const runtime = process.env.WORKSPACE_RUNTIME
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
    '--label',
    `termless.spec=${containerSpec(userId, profile)}`,
    '--restart',
    'unless-stopped',
    // Short of memory the host gives up a terminal before the database
    '--oom-score-adj',
    '500',
    ...(runtime ? ['--runtime', runtime] : []),
    '--user',
    'node',
    '--cap-drop',
    'ALL',
    ...profileArguments(profile),
    '--memory',
    process.env.WORKSPACE_MEMORY ?? '2g',
    '--cpus',
    cpuLimit(process.env.WORKSPACE_CPUS),
    '--pids-limit',
    process.env.WORKSPACE_PIDS ?? '512',
    '--network',
    networkName(userId),
    ...proxyArguments(),
    ...(proxyIp ? ['--add-host', `egress:${proxyIp}`] : []),
    '--volume',
    `termless-home-${userId}:${HOME}`,
    IMAGE,
    'sleep',
    'infinity',
  ]
}

/** Docker refuses to start a container with more CPUs than the host has. */
export const cpuLimit = (wanted = '2', available = availableParallelism()) =>
  String(Math.min(Number(wanted) || 2, available))

/** Errors carry only docker's stderr: the command line may contain the user's secrets. */
async function docker(arguments_: string[], timeout = 120_000): Promise<string> {
  try {
    const { stdout } = await execFileAsync('docker', arguments_, {
      maxBuffer: 4 * 1024 * 1024,
      timeout,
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

export const exec = (userId: string, arguments_: string[], timeout?: number) =>
  docker(['exec', containerName(userId), ...arguments_], timeout)

const networkExists = (name: string) => succeeds(['network', 'inspect', name])

async function createSharedNetwork(name: string): Promise<void> {
  // Containers of different users must not reach each other
  const options = ['--opt', 'com.docker.network.bridge.enable_icc=false']
  await docker(['network', 'create', ...options, name]).catch(async (error: unknown) => {
    if (!(await networkExists(name))) throw error
  })
}

/** No route to the internet or the host: the egress proxy is the only peer. */
async function createIsolatedNetwork(name: string, attempts = 20): Promise<void> {
  // Explicit /28 subnets: Docker's default pools run out after about 30 networks
  const subnet = `${SUBNET_PREFIX}.${randomInt(256)}.${randomInt(16) * 16}/28`
  const options = [
    '--internal',
    '--opt',
    'com.docker.network.bridge.gateway_mode_ipv4=isolated',
    '--subnet',
    subnet,
  ]
  try {
    await docker(['network', 'create', ...options, name])
  } catch (error) {
    if (await networkExists(name)) return
    if (attempts <= 1) throw error
    await createIsolatedNetwork(name, attempts - 1)
  }
}

const inspect = (kind: 'container' | 'network', name: string, format: string) =>
  docker([kind, 'inspect', '--format', format, name]).then((output) => output.trim())

/** `docker network connect` cannot set a MAC address; the Engine API behind it can. */
function connectEndpoint(network: string, container: string, address: string): Promise<void> {
  /* eslint-disable @typescript-eslint/naming-convention -- field names of the Engine API */
  const body = JSON.stringify({
    Container: container,
    EndpointConfig: { IPAMConfig: { IPv4Address: address }, MacAddress: proxyMac(address) },
  })
  const options = {
    socketPath: '/var/run/docker.sock',
    method: 'POST',
    path: `/networks/${network}/connect`,
    headers: { 'content-type': 'application/json' },
    timeout: 30_000,
  }
  /* eslint-enable @typescript-eslint/naming-convention */
  return new Promise((resolve, reject) => {
    const call = request(options, (response) => {
      let answer = ''
      response.on('data', (chunk: Buffer) => (answer += chunk.toString()))
      response.on('end', () => {
        if (response.statusCode === 200) resolve()
        else reject(new RunnerError(502, answer.trim() || 'docker network connect failed'))
      })
    })
    call.on('timeout', () => call.destroy(new RunnerError(502, 'Docker does not answer')))
    call.on('error', reject)
    call.end(body)
  })
}

/** Connects the proxy at its fixed address. Repeated: a recreated proxy has lost its networks. */
async function connectProxy(network: string, proxy: string): Promise<string> {
  const subnet = await inspect('network', network, '{{(index .IPAM.Config 0).Subnet}}')
  const address = proxyAddress(subnet)
  const endpoint = `{{with index .NetworkSettings.Networks "${network}"}}{{.IPAddress}} {{.MacAddress}}{{end}}`
  const current = await inspect('container', proxy, endpoint)
  if (current !== `${address} ${proxyMac(address)}`) {
    // Connected before addresses were fixed
    if (current) await docker(['network', 'disconnect', network, proxy])
    await connectEndpoint(network, proxy, address)
  }
  return address
}

/** Returns the proxy's address on the user's network, or nothing without an egress proxy. */
async function ensureNetwork(userId: string): Promise<string | undefined> {
  const name = networkName(userId)
  const proxy = process.env.EGRESS_CONTAINER
  const exists = await networkExists(name)
  if (!proxy) {
    if (!exists) await createSharedNetwork(name)
    return
  }
  if (!exists) await createIsolatedNetwork(name)
  return connectProxy(name, proxy)
}

const restoreUser = (userId: string) =>
  serialized(userId, async () => {
    // Removed meanwhile: its network must not come back
    if ((await containerLabel(userId)) !== undefined) await ensureNetwork(userId)
  })

/**
 * A deployment recreates the proxy, which then has no way to any running terminal. Safe to repeat.
 */
export async function restoreProxy(): Promise<void> {
  if (!process.env.EGRESS_CONTAINER) return
  const format = '{{.Label "termless.user"}}'
  const list = await docker(['ps', '--all', '--filter', 'label=termless.user', '--format', format])
  const users = list.split('\n').filter(Boolean)
  await Promise.all(users.map((userId) => restoreUser(userId)))
}

async function containerLabel(userId: string): Promise<string | undefined> {
  const format = '{{index .Config.Labels "termless.spec"}}'
  try {
    const label = await docker(['container', 'inspect', '--format', format, containerName(userId)])
    return label.trim()
  } catch {
    return
  }
}

// Packages vanish with the container; this user script brings them back
const SETUP_SCRIPT =
  'if [ -x ~/.termless/setup.sh ]; then ~/.termless/setup.sh > ~/.termless/setup.log 2>&1; fi'

/**
 * Without a profile an existing container is kept as it is; only session creation, which knows the
 * owner's role, replaces a container of another profile. $HOME survives the replacement.
 */
export const ensureContainer = (userId: string, profile?: Profile) =>
  // Parallel requests of one user would race for the same container and network names
  serialized(userId, () => createOrStart(userId, profile))

async function createOrStart(userId: string, profile?: Profile): Promise<void> {
  const name = containerName(userId)
  const current = await containerLabel(userId)
  const wanted = profile ?? (current?.startsWith('packages:') ? 'packages' : 'base')
  const proxyIp = await ensureNetwork(userId)
  if (current === containerSpec(userId, wanted)) {
    await docker(['start', name])
    // A newer image (fresh tools) is taken over once no terminal would be lost
    if (!(await isOutdated(name)) || (await hasAnySession(userId))) return
  }
  if (current !== undefined) await forceRemove(userId)
  await docker(containerRunCommand(userId, wanted, proxyIp))
  await docker(['exec', '--detach', name, 'bash', '-lc', SETUP_SCRIPT])
}

async function imageId(format: string, type: string, name: string) {
  const id = await docker([type, 'inspect', '--format', format, name])
  return id.trim()
}

async function isOutdated(name: string): Promise<boolean> {
  try {
    const running = await imageId('{{.Image}}', 'container', name)
    return running !== (await imageId('{{.Id}}', 'image', IMAGE))
  } catch {
    return false
  }
}

const hasAnySession = (userId: string) =>
  succeeds(['exec', containerName(userId), 'tmux', 'list-sessions'])

const forceRemove = (userId: string) => docker(['rm', '--force', containerName(userId)])

export const removeContainer = (userId: string) =>
  serialized(userId, async () => {
    // Screens are saved first: the terminals show them again in the new container
    await succeeds(['exec', containerName(userId), 'bash', '-c', SNAPSHOT_SCRIPT])
    await forceRemove(userId)
  })

/** Whether the user's container was made from an image that has been replaced since. */
export async function environmentStatus(userId: string): Promise<{ outdated: boolean }> {
  return { outdated: await isOutdated(containerName(userId)) }
}

const hasSession = (userId: string, name: string) =>
  succeeds(['exec', containerName(userId), 'tmux', 'has-session', '-t', `=${name}`])

async function requireDiskSpace(userId: string) {
  const usage = await exec(userId, ['du', '-sm', HOME])
  if (Number.parseInt(usage, 10) >= DISK_QUOTA_MB) {
    throw new RunnerError(507, 'Disk quota exceeded')
  }
}

export type SessionEnvironment = Pick<SessionSpec, 'env' | 'profile'>

export interface SessionSpec {
  tool: Tool
  env: Record<string, string>
  profile: Profile
  workspace?: string | undefined
}

export async function ensureSession(userId: string, name: string, spec: SessionSpec) {
  await ensureContainer(userId, spec.profile)
  if (await hasSession(userId, name)) return

  await requireDiskSpace(userId)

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
    ...sessionCommand(spec.tool, name),
  ]).catch(async (error: unknown) => {
    if (!(await hasSession(userId, name))) throw error
  })
}

export async function killSession(userId: string, name: string): Promise<void> {
  if (await hasSession(userId, name)) await exec(userId, ['tmux', 'kill-session', '-t', `=${name}`])
  // A closed terminal leaves nothing behind; a stopped container has no way to be asked
  await succeeds(['exec', containerName(userId), 'rm', '-f', scrollbackFile(HOME, name)])
}

/** Looks only at running containers: saving must never start one. */
export async function snapshotTerminals(): Promise<void> {
  const format = '{{.Names}}'
  const list = await docker(['ps', '--filter', 'label=termless.user', '--format', format])
  // One at a time: the server may have a single core
  for (const name of list.split('\n').filter(Boolean)) {
    await succeeds(['exec', name, 'bash', '-c', SNAPSHOT_SCRIPT])
  }
}

/** What Claude Code reports in each terminal; a stopped container has nothing to say. */
export async function agentActivity(userId: string): Promise<Activity[]> {
  const output = await exec(userId, ['tmux', 'list-sessions', '-F', ACTIVITY_FORMAT]).catch(
    () => '',
  )
  return parseActivity(output)
}

/** Starts an agent on a prompt in its own tmux session; asking again changes nothing. */
export async function startTask(userId: string, id: string, task: TaskSpec & SessionEnvironment) {
  await ensureContainer(userId, task.profile)
  const out = taskDirectory(HOME, id)
  if (await hasSession(userId, taskSession(id))) return
  if (await succeeds(['exec', containerName(userId), 'test', '-f', `${out}/exit`])) return
  await requireDiskSpace(userId)
  const write = 'umask 077; mkdir -p "$1" && printf %s "$2" > "$1/prompt"'
  await exec(userId, ['bash', '-c', write, 'bash', out, task.prompt])
  const directory = task.directory ? `${HOME}/${task.directory}` : HOME
  const environment = Object.entries(task.env).flatMap(([key, value]) => ['-e', `${key}=${value}`])
  await exec(userId, [
    'tmux',
    'new-session',
    '-d',
    '-s',
    taskSession(id),
    ...environment,
    'bash',
    '-lc',
    TASK_SCRIPT,
    'bash',
    directory,
    out,
    task.tool,
    task.mode,
    task.conversation ?? '',
    task.resumes ? '1' : '0',
  ])
}

/** Never creates or starts a container: a task of a stopped one is lost. */
export async function taskReport(userId: string, id: string): Promise<TaskReport> {
  const out = taskDirectory(HOME, id)
  const read = (file: string) => exec(userId, ['cat', `${out}/${file}`]).catch(() => '')
  const exit = await read('exit')
  if (exit === '') {
    return { state: (await hasSession(userId, taskSession(id))) ? 'running' : 'lost' }
  }
  return {
    state: 'finished',
    exitCode: Number(exit.trim()),
    output: cleanOutput(await read('output')),
    diff: await read('diff'),
  }
}

/** Stops the task if it runs and removes its files. */
export async function removeTask(userId: string, id: string): Promise<void> {
  if (await hasSession(userId, taskSession(id))) {
    await exec(userId, ['tmux', 'kill-session', '-t', `=${taskSession(id)}`])
  }
  await succeeds(['exec', containerName(userId), 'rm', '-rf', taskDirectory(HOME, id)])
}

export async function sendCommand(userId: string, name: string, command: string): Promise<void> {
  await exec(userId, ['tmux', 'send-keys', '-t', `=${name}:`, '-l', '--', command])
  await exec(userId, ['tmux', 'send-keys', '-t', `=${name}:`, 'Enter'])
}

const CLONE_TIMEOUT_MS = 170_000

export async function createWorkspace(userId: string, workspace: string, cloneUrl?: string) {
  await ensureContainer(userId)
  const directory = `${HOME}/${workspace}`
  if (!cloneUrl) {
    await exec(userId, ['mkdir', '-p', directory])
    return
  }
  // A repository that asks for a password fails at once instead of waiting for nobody
  const clone = ['env', 'GIT_TERMINAL_PROMPT=0', 'git', 'clone', '--', cloneUrl, directory]
  await exec(userId, clone, CLONE_TIMEOUT_MS)
}

/** Directories a terminal can start in: two levels of the home directory, nothing hidden. */
export async function listFolders(userId: string): Promise<string[]> {
  await ensureContainer(userId)
  const output = await exec(userId, [
    'find',
    HOME,
    '-mindepth',
    '1',
    '-maxdepth',
    '2',
    '(',
    '-name',
    '.*',
    '-o',
    '-name',
    'node_modules',
    ')',
    '-prune',
    '-o',
    '-type',
    'd',
    '-printf',
    String.raw`%P\n`,
  ])
  return parseFolders(output)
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

export interface ContainerStats {
  running: boolean
  cpuPercent: number
  memoryPercent: number
  memory: string
  processes: number
}

const STOPPED: ContainerStats = {
  running: false,
  cpuPercent: 0,
  memoryPercent: 0,
  memory: '',
  processes: 0,
}

/** One line of `docker stats --format '{{json .}}'`; a stopped container reports no processes. */
export function parseStats(line: string): ContainerStats {
  const raw = JSON.parse(line) as Record<string, string>
  const processes = Number(raw.PIDs) || 0
  if (processes === 0) return STOPPED
  return {
    running: true,
    cpuPercent: Number.parseFloat(raw.CPUPerc ?? '') || 0,
    memoryPercent: Number.parseFloat(raw.MemPerc ?? '') || 0,
    memory: raw.MemUsage ?? '',
    processes,
  }
}

/** Never creates or starts a container: looking at the panel must not cost resources. */
export async function containerStats(userId: string): Promise<ContainerStats> {
  const name = containerName(userId)
  if (!(await succeeds(['container', 'inspect', name]))) return STOPPED
  return parseStats(await docker(['stats', '--no-stream', '--format', '{{json .}}', name]))
}

/** Erases everything the runner holds for a user. Safe to repeat. */
export const removeUserData = (userId: string) =>
  serialized(userId, async () => {
    await forceRemove(userId)
    // --force: a user who never opened a terminal has no volume
    await docker(['volume', 'rm', '--force', `termless-home-${userId}`])
    const proxy = process.env.EGRESS_CONTAINER
    if (!proxy) return
    const network = networkName(userId)
    if (!(await networkExists(network))) return
    await succeeds(['network', 'disconnect', network, proxy])
    await docker(['network', 'rm', network])
  })
