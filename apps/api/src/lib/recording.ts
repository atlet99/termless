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

import { createWriteStream, mkdirSync } from 'node:fs'
import path from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { finished } from 'node:stream/promises'

export interface TerminalSize {
  cols: number
  rows: number
}

export interface Recording {
  filePath: string
  write: (data: Buffer) => void
  resize: (size: TerminalSize) => void
  stop: () => Promise<{ duration: number; sizeBytes: number }>
}

// A flooding process must not fill the disk shared with every other recording
const maxBytes = () => (Number(process.env.RECORDING_MAX_MB) || 50) * 1024 * 1024

/** Writes an asciicast v2 file. */
export function startRecording(userId: string, sessionId: string, size: TerminalSize): Recording {
  // eslint-disable-next-line sonarjs/publicly-writable-directories -- recordings are per-user, not public
  const directory = path.join(process.env.RECORDINGS_DIR ?? '/tmp/termless-recordings', userId)
  mkdirSync(directory, { recursive: true })

  const startTime = Date.now()
  const filePath = path.join(directory, `${sessionId}-${startTime}.cast`)
  const stream = createWriteStream(filePath)
  // Observed here so that a full disk cannot crash the process; stop() reports it
  const done = finished(stream)
  done.catch(() => {
    // reported by stop()
  })
  const decoder = new StringDecoder('utf8')
  let sizeBytes = 0
  let started = false

  const line = (value: unknown) => {
    const text = `${JSON.stringify(value)}\n`
    sizeBytes += Buffer.byteLength(text)
    stream.write(text)
  }
  const elapsed = () => (Date.now() - startTime) / 1000
  // The header is written late so that it carries the size the browser reported
  const header = () => {
    if (started) return
    started = true
    line({
      version: 2,
      width: size.cols,
      height: size.rows,
      timestamp: Math.floor(startTime / 1000),
    })
  }

  return {
    filePath,
    write(data) {
      header()
      const text = decoder.write(data)
      if (text && sizeBytes < maxBytes()) line([elapsed(), 'o', text])
    },
    resize(next) {
      if (next.cols === size.cols && next.rows === size.rows) return
      size = next
      if (started) line([elapsed(), 'r', `${next.cols}x${next.rows}`])
    },
    async stop() {
      header()
      stream.end()
      await done
      return { duration: Math.round(elapsed()), sizeBytes }
    },
  }
}

/** The size from a resize control frame of the terminal protocol. */
export function parseResize(frame: Buffer): TerminalSize | undefined {
  try {
    const { type, cols, rows } = JSON.parse(frame.toString()) as Record<string, unknown>
    if (type !== 'resize') return
    if (!Number.isInteger(cols) || !Number.isInteger(rows)) return
    return { cols: cols as number, rows: rows as number }
  } catch {
    return
  }
}
