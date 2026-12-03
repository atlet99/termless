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

import WebSocket from 'ws'

export interface Bridge {
  connect: (upstream: WebSocket, onOutput?: (data: Buffer) => void) => void
}

/**
 * Pipes a browser socket to the runner. Must be created before the first await in the handler:
 * frames the browser sends while access is being checked are queued, not lost.
 */
export function bridge(
  client: WebSocket,
  allow: (data: Buffer, isBinary: boolean) => boolean = () => true,
): Bridge {
  const queue: [Buffer, boolean][] = []
  let upstream: WebSocket | null = null
  const send = (data: Buffer, isBinary: boolean) => {
    upstream?.send(data, { binary: isBinary })
  }

  client.on('message', (data: Buffer, isBinary: boolean) => {
    if (!allow(data, isBinary)) return
    if (upstream?.readyState === WebSocket.OPEN) send(data, isBinary)
    else if (queue.length < 100) queue.push([data, isBinary])
  })
  client.on('close', () => {
    upstream?.close()
  })
  client.on('error', () => {
    upstream?.close()
  })

  return {
    connect(socket, onOutput) {
      upstream = socket
      if (client.readyState !== WebSocket.OPEN) {
        socket.on('open', () => {
          socket.close()
        })
      }
      socket.on('open', () => {
        for (const [data, isBinary] of queue.splice(0)) send(data, isBinary)
      })
      socket.on('message', (data: Buffer, isBinary: boolean) => {
        client.send(data, { binary: isBinary })
        if (isBinary) onOutput?.(data)
      })
      socket.on('close', () => {
        client.close(1000, 'Terminal closed')
      })
      socket.on('error', () => {
        client.close(1011, 'Terminal runner error')
      })
    },
  }
}
