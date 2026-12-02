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

import type { Terminal } from '@xterm/xterm'

const encoder = new TextEncoder()

/**
 * Binary frames carry terminal bytes, text frames JSON control messages. Output is acknowledged
 * after xterm has rendered it, which lets the server pause a flooding process.
 */
export function openTerminalSocket(term: Terminal, path: string) {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(`${protocol}//${window.location.host}${path}`)
  socket.binaryType = 'arraybuffer'

  const send = (data: string | Uint8Array<ArrayBuffer>) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(data)
  }
  const sendSize = () => {
    send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }))
  }

  socket.addEventListener('open', sendSize)
  socket.addEventListener('message', (event: MessageEvent<string | ArrayBuffer>) => {
    if (typeof event.data === 'string') return
    const bytes = new Uint8Array(event.data)
    term.write(bytes, () => {
      send(JSON.stringify({ type: 'ack', bytes: bytes.length }))
    })
  })

  const subscriptions = [
    term.onData((data) => {
      send(encoder.encode(data))
    }),
    term.onResize(sendSize),
  ]

  return {
    socket,
    dispose() {
      for (const subscription of subscriptions) subscription.dispose()
      socket.close()
    },
  }
}
