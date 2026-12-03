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

/* eslint-disable @typescript-eslint/naming-convention, unicorn/import-style */
import { chmodSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Writable } from 'node:stream'

import { parseTool, workspaceNameFromUrl } from './input.js'

const CONFIG_DIR = join(homedir(), '.termless')
const CONFIG_FILE = join(CONFIG_DIR, 'config.json')

interface Config {
  apiUrl?: string
  token?: string
}

function loadConfig(): Config {
  if (!existsSync(CONFIG_FILE)) return {}
  try {
    return JSON.parse(readFileSync(CONFIG_FILE, 'utf8')) as Config
  } catch {
    return {}
  }
}

function saveConfig(config: Config): void {
  if (!existsSync(CONFIG_DIR)) {
    mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 })
  }
  // The file holds a login token; mode applies only when the file is created
  writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), { mode: 0o600 })
  chmodSync(CONFIG_FILE, 0o600)
}

function environment(name: 'API_URL' | 'TOKEN'): string | undefined {
  return process.env[`TERMLESS_${name}`] ?? process.env[`TERMLNESS_${name}`]
}

function getApiUrl(): string {
  const config = loadConfig()
  return config.apiUrl ?? environment('API_URL') ?? 'http://localhost:3000'
}

function getToken(): string {
  const config = loadConfig()
  return config.token ?? environment('TOKEN') ?? ''
}

async function fetchApi<T>(urlPath: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(`${getApiUrl()}${urlPath}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    const err = body as Record<string, string>
    throw new Error(err.message || err.error || `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

async function prompt(message: string): Promise<string> {
  const { createInterface } = await import('node:readline/promises')
  const reader = createInterface({ input: process.stdin, output: process.stdout })
  const result = await reader.question(message)
  reader.close()
  return result
}

/** Reads a line without echoing it. */
async function promptSecret(message: string): Promise<string> {
  const { createInterface } = await import('node:readline/promises')
  const muted = new Writable({
    write: (_chunk, _encoding, done) => {
      done()
    },
  })
  // Raw mode first: anything typed after the prompt appears must not be echoed by the tty
  const reader = createInterface({
    input: process.stdin,
    output: muted,
    terminal: process.stdin.isTTY,
  })
  process.stdout.write(message)
  const result = await reader.question('')
  reader.close()
  process.stdout.write('\n')
  return result
}

async function login(): Promise<void> {
  const defaultUrl = 'http://localhost:3000'
  const envUrl = environment('API_URL')
  const apiUrl =
    envUrl !== undefined && envUrl !== ''
      ? envUrl
      : (await prompt(`API URL (default: ${defaultUrl}): `)) || defaultUrl

  const email = await prompt('Email: ')
  const password = await promptSecret('Password: ')

  const attempt = (totpCode?: string): Promise<Response> =>
    fetch(`${apiUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, ...(totpCode ? { totpCode } : {}) }),
    })

  try {
    let response = await attempt()
    let body = (await response.json()) as Record<string, string>
    if (body.code === 'TOTP_SETUP_REQUIRED') {
      console.log(`Add this key to your authenticator app: ${body.secret}`)
    }
    if (body.code === 'TOTP_REQUIRED' || body.code === 'TOTP_SETUP_REQUIRED') {
      response = await attempt(await prompt('Authenticator code: '))
      body = (await response.json()) as Record<string, string>
    }
    if (!response.ok) {
      console.error(`Login failed: ${body.error}`)
      process.exit(1)
    }
    const result = body as unknown as { token: string; user: { email: string; role: string } }
    saveConfig({ apiUrl, token: result.token })
    console.log(`Logged in as ${result.user.email} (${result.user.role})`)
  } catch {
    console.error('Login failed: invalid response')
    process.exit(1)
  }
}

async function sessionsList(): Promise<void> {
  const sessions =
    await fetchApi<Array<{ id: string; tool: string; name: string | null }>>('/api/v1/sessions')
  console.table(sessions)
}

async function sessionsCreate(): Promise<void> {
  const tool = parseTool(await prompt('Tool (opencode/claude/bash): '))
  if (!tool) {
    console.error('Unknown tool')
    process.exit(1)
  }
  const name = await prompt('Session name (optional): ')

  try {
    const session = await fetchApi<{ id: string; wsUrl: string }>('/api/v1/sessions', {
      method: 'POST',
      body: JSON.stringify({ tool, name: name || undefined }),
    })
    console.log(`Session created: ${session.id}`)
    console.log(`WebSocket URL: ${session.wsUrl}`)
  } catch {
    console.error('Create failed')
  }
}

async function sessionsExec(): Promise<void> {
  const [sessionId, ...words] = process.argv.slice(4)
  const command = words.join(' ')
  if (!sessionId || !command) {
    console.error('Usage: termless sessions exec <sessionId> <command>')
    process.exit(1)
  }
  try {
    await fetchApi(`/api/v1/sessions/${sessionId}/exec`, {
      method: 'POST',
      body: JSON.stringify({ command }),
    })
    console.log('Command sent.')
  } catch {
    console.error('Exec failed')
  }
}

async function workspacesList(): Promise<void> {
  const workspaces =
    await fetchApi<Array<{ id: string; name: string; path: string }>>('/api/v1/workspaces')
  console.table(workspaces)
}

async function workspacesClone(): Promise<void> {
  const url = await prompt('Git URL: ')
  const name = (await prompt('Workspace name (optional): ')) || workspaceNameFromUrl(url)

  try {
    const workspace = await fetchApi<{ id: string; name: string }>('/api/v1/workspaces/clone', {
      method: 'POST',
      body: JSON.stringify({ url, name }),
    })
    console.log(`Workspace cloned: ${workspace.name}`)
  } catch {
    console.error('Clone failed')
  }
}

async function snippetsList(): Promise<void> {
  const snippets =
    await fetchApi<Array<{ id: string; name: string; command: string }>>('/api/v1/snippets')
  console.table(snippets)
}

async function snippetsRun(): Promise<void> {
  const [snippetId, sessionId] = process.argv.slice(4)
  if (!snippetId || !sessionId) {
    console.error('Usage: termless snippets run <snippetId> <sessionId>')
    process.exit(1)
  }
  const snippets = await fetchApi<{ id: string; command: string }[]>('/api/v1/snippets')
  const snippet = snippets.find((item) => item.id === snippetId)
  if (!snippet) {
    console.error('Snippet not found')
    process.exit(1)
  }
  await fetchApi(`/api/v1/sessions/${sessionId}/exec`, {
    method: 'POST',
    body: JSON.stringify({ command: snippet.command }),
  })
  console.log('Command sent.')
}

function printUsage(): void {
  console.log(`Termless CLI

Usage:
  termless login                    — configure API URL + token
  termless sessions list             — list terminal sessions
  termless sessions create           — create new session
  termless sessions exec <id> <cmd>    — execute command in session
  termless workspaces list           — list workspaces
  termless workspaces clone            — clone git repository
  termless snippets list             — list command snippets
  termless snippets run <id> <session> — run snippet in a session
`)
}

async function main(): Promise<void> {
  const [, , command, subcmd] = process.argv

  if (!command || command === '--help' || command === '-h') {
    printUsage()
    return
  }

  switch (command) {
    case 'login': {
      await login()
      break
    }
    case 'sessions': {
      switch (subcmd) {
        case 'list': {
          await sessionsList()
          break
        }
        case 'create': {
          await sessionsCreate()
          break
        }
        case 'exec': {
          await sessionsExec()
          break
        }
        default: {
          console.error(`Unknown sessions subcommand: ${subcmd}`)
          process.exit(1)
        }
      }
      break
    }
    case 'workspaces': {
      switch (subcmd) {
        case 'list': {
          await workspacesList()
          break
        }
        case 'clone': {
          await workspacesClone()
          break
        }
        default: {
          console.error(`Unknown workspaces subcommand: ${subcmd}`)
          process.exit(1)
        }
      }
      break
    }
    case 'snippets': {
      switch (subcmd) {
        case 'list': {
          await snippetsList()
          break
        }
        case 'run': {
          await snippetsRun()
          break
        }
        default: {
          console.error(`Unknown snippets subcommand: ${subcmd}`)
          process.exit(1)
        }
      }
      break
    }
    default: {
      console.error(`Unknown command: ${command}`)
      printUsage()
      process.exit(1)
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
