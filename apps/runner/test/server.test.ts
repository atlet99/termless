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

/* eslint-disable @typescript-eslint/naming-convention, sonarjs/no-hardcoded-ip -- invalid names and addresses are the fixtures */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  parseStats,
  proxyAddress,
  proxyMac,
  containerRunCommand as runArguments,
} from '../src/docker.js'
import { buildServer } from '../src/server.js'

const TOKEN = 't'.repeat(32)
const SESSION_URL = '/users/u1/sessions/s1'
let app: Awaited<ReturnType<typeof buildServer>>

beforeAll(async () => {
  app = await buildServer(TOKEN)
})

afterAll(async () => {
  await app.close()
})

describe('runner', () => {
  it('replaces containers when the runtime changes', () => {
    const before = runArguments('u1').find((part) => part.startsWith('termless.spec='))
    vi.stubEnv('WORKSPACE_RUNTIME', 'runsc')
    const command = runArguments('u1')
    vi.unstubAllEnvs()
    expect(command.join(' ')).toContain('--runtime runsc')
    expect(command).toContain(`${before ?? ''}:runsc`)
  })

  it.each(['1.2.3; id', '$(id)', '../x', 'v1'])('refuses the tool version %s', async (version) => {
    const response = await app.inject({
      method: 'PUT',
      url: '/users/u1/tools',
      headers: { authorization: `Bearer ${TOKEN}` },
      payload: { tool: 'claude', version },
    })
    expect(response.statusCode).toBe(400)
  })

  it('rejects callers without the token', async () => {
    const response = await app.inject({ method: 'DELETE', url: SESSION_URL })
    expect(response.statusCode).toBe(401)
  })

  it.each([
    ['/users/..%2Fx/sessions/s1', { tool: 'BASH' }],
    ['/users/u1/sessions/a%3Ab', { tool: 'BASH' }],
    [SESSION_URL, { tool: 'sh' }],
    [SESSION_URL, { tool: 'BASH', workspace: '../etc' }],
    [SESSION_URL, { tool: 'BASH', workspace: 'a/../..' }],
    [SESSION_URL, { tool: 'BASH', workspace: '/etc' }],
    [SESSION_URL, { tool: 'BASH', env: { 'A=B': 'x' } }],
    [SESSION_URL, { tool: 'BASH', profile: 'privileged' }],
    ['/users/u1/workspaces/w', { cloneUrl: '--upload-pack=id' }],
  ])('rejects unsafe input %s', async (url, payload) => {
    const response = await app.inject({
      method: 'PUT',
      url,
      headers: { authorization: `Bearer ${TOKEN}` },
      payload,
    })
    expect(response.statusCode).toBe(400)
  })

  it('starts containers unprivileged, limited and with a per-user volume', () => {
    const command = runArguments('u1').join(' ')
    expect(command).toContain('--cap-drop ALL')
    expect(command).toContain('--security-opt no-new-privileges')
    expect(command).toContain('--pids-limit 512')
    expect(command).toContain('termless-home-u1:/home/node')
    expect(command).not.toContain('docker.sock')
    expect(command).not.toContain('--cap-add')
  })

  it('lets only the packages profile gain privileges, without administration capabilities', () => {
    const command = runArguments('u1', 'packages').join(' ')
    expect(command).toContain('--cap-drop ALL')
    expect(command).toContain('--cap-add SETUID')
    expect(command).not.toContain('no-new-privileges')
    expect(command).not.toMatch(/SYS_ADMIN|NET_ADMIN|NET_RAW|--privileged/)
  })

  it('puts each user on a private network behind the egress proxy', () => {
    vi.stubEnv('EGRESS_CONTAINER', 'proxy')
    const command = runArguments('u1').join(' ')
    vi.unstubAllEnvs()
    expect(command).toContain('--network termless_workspaces-u1')
    expect(command).toContain('--env HTTPS_PROXY=http://egress:3128')
  })

  it('reads docker stats and recognises a stopped container', () => {
    const line = '{"CPUPerc":"12.50%","MemPerc":"3.20%","MemUsage":"66MiB / 2GiB","PIDs":"5"}'
    expect(parseStats(line)).toEqual({
      running: true,
      cpuPercent: 12.5,
      memoryPercent: 3.2,
      memory: '66MiB / 2GiB',
      processes: 5,
    })
    expect(parseStats('{"CPUPerc":"0.00%","PIDs":"0"}').running).toBe(false)
  })

  it('pins the proxy to the last host address and names it without DNS', () => {
    expect(proxyAddress('10.213.5.16/28')).toBe('10.213.5.30')
    expect(proxyAddress('10.1.2.0/24')).toBe('10.1.2.254')
    expect(proxyMac('10.213.5.30')).toBe('02:42:0a:d5:05:1e')
    expect(() => proxyAddress('172.18.0.0/16')).toThrow('Unsupported')
    expect(runArguments('u1', 'base', '10.213.5.30').join(' ')).toContain(
      '--add-host egress:10.213.5.30',
    )
  })
})
