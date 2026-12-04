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

import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterAll, describe, expect, it, vi } from 'vitest'

const bin = mkdtempSync(path.join(tmpdir(), 'status-'))
afterAll(() => {
  rmSync(bin, { recursive: true, force: true })
  vi.unstubAllEnvs()
})

const directory = path.resolve(import.meta.dirname, '../../../infra/docker')

interface Plugin {
  event: (input: { event: { type: string; properties?: object } }) => Promise<void>
}

describe('opencode status plugin', () => {
  it('reports the session the user talks to, not its subagents', async () => {
    const log = path.join(bin, 'log')
    writeFileSync(path.join(bin, 'termless-status'), `#!/bin/sh\necho "$1" >> ${log}\n`)
    chmodSync(path.join(bin, 'termless-status'), 0o755)
    vi.stubEnv('PATH', `${bin}:${process.env.PATH ?? ''}`)
    // Outside the package, so addressed by its file; opencode takes every export for a plugin
    const file = path.join(directory, 'opencode-status.js')
    const exports = (await import(pathToFileURL(file).href)) as Record<
      string,
      () => Promise<Plugin>
    >
    const create = Object.values(exports)
    expect(create).toHaveLength(1)
    const plugin = await (create[0] as () => Promise<Plugin>)()
    const send = (type: string, properties: object): Promise<void> =>
      plugin.event({ event: { type, properties } })

    await send('session.status', { sessionID: 'main', status: { type: 'busy' } })
    await send('session.created', { info: { id: 'sub', parentID: 'main' } })
    await send('session.idle', { sessionID: 'sub' })
    await send('permission.asked', { sessionID: 'main' })
    await send('permission.replied', { sessionID: 'main' })
    await send('session.idle', { sessionID: 'main' })

    expect(readFileSync(log, 'utf8')).toBe('working\nwaiting\nworking\ndone\n')
  })

  it('is what the configuration of the image names', () => {
    const config = readFileSync(path.join(directory, 'opencode-config.json'), 'utf8')
    expect(config).toContain('file:///etc/opencode/opencode-status.js')
    expect(existsSync(path.join(directory, 'opencode-status.js'))).toBe(true)
  })
})
