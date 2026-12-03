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

import { spawn } from 'node-pty'

import { containerName } from './docker.js'

import type { WebSocket } from '@fastify/websocket'

const HIGH_WATERMARK = 256 * 1024
const LOW_WATERMARK = 32 * 1024

export interface AttachOptions {
  userId: string
  name: string
  cols: number
  rows: number
  readonly: boolean
}

interface Control {
  type?: string
  cols?: number
  rows?: number
  bytes?: number
}

function parseControl(text: string): Control {
  try {
    return JSON.parse(text) as Control
  } catch {
    return {}
  }
}

// A key sequence no keyboard produces: written by us to detach, instead of a tmux prefix key
const DETACH = '\u001B[999~'

// Applied at every attach, so containers of older images behave the same. Without a prefix key
// every shortcut, Ctrl+B included, reaches the program; tabs replace tmux windows
const TMUX_SETUP = [
  ['set', '-g', 'prefix', 'None'],
  ['set', '-s', 'escape-time', '10'],
  ['set', '-g', 'set-clipboard', 'on'],
  ['set', '-s', 'user-keys[0]', DETACH],
  ['bind', '-n', 'User0', 'detach-client'],
].flatMap((command) => [...command, ';'])

/**
 * Binary frames are terminal bytes both ways, text frames are JSON control messages. The client
 * acknowledges rendered bytes; the PTY pauses while too many are in flight.
 */
export function attach(socket: WebSocket, options: AttachOptions): void {
  const { userId, name, cols, rows, readonly } = options
  const terminal = spawn(
    'docker',
    [
      'exec',
      '-it',
      '-e',
      'TERM=xterm-256color',
      containerName(userId),
      'tmux',
      ...TMUX_SETUP,
      'attach-session',
      '-t',
      `=${name}`,
      ...(readonly ? ['-r', '-f', 'ignore-size'] : []),
    ],
    { cols, rows, encoding: null },
  )

  let unacked = 0
  let paused = false

  terminal.onData((data) => {
    const chunk = data as unknown as Buffer
    socket.send(chunk)
    unacked += chunk.length
    if (!paused && unacked > HIGH_WATERMARK) {
      paused = true
      terminal.pause()
    }
  })

  terminal.onExit(() => {
    socket.close(1000, 'Terminal closed')
  })

  socket.on('message', (data: Buffer, isBinary: boolean) => {
    if (isBinary) {
      if (!readonly) terminal.write(data)
      return
    }
    const message = parseControl(data.toString())
    if (message.type === 'ack') {
      unacked = Math.max(0, unacked - (Number(message.bytes) || 0))
      if (paused && unacked < LOW_WATERMARK) {
        paused = false
        terminal.resume()
      }
    } else if (message.type === 'resize' && Number(message.cols) > 0 && Number(message.rows) > 0) {
      terminal.resize(Math.min(Number(message.cols), 1000), Math.min(Number(message.rows), 1000))
    }
  })

  socket.on('close', () => {
    // Detaching is clean: killing `docker exec` alone leaves the tmux client in the container
    terminal.write(DETACH)
    setTimeout(() => {
      terminal.kill()
    }, 1000).unref()
  })
}
