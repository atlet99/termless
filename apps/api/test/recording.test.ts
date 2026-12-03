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

import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { parseResize, startRecording, type Recording } from '../src/lib/recording.js'

afterEach(() => {
  vi.unstubAllEnvs()
})

type Event = [number, string, string]

interface Cast {
  sizeBytes: number
  text: string
  header: unknown
  events: Event[]
}

async function record(feed: (recording: Recording) => void): Promise<Cast> {
  vi.stubEnv('RECORDINGS_DIR', await mkdtemp(path.join(tmpdir(), 'cast-')))
  const recording = startRecording('u1', 's1', { cols: 80, rows: 24 })
  feed(recording)
  const { sizeBytes } = await recording.stop()
  const text = await readFile(recording.filePath, 'utf8')
  const [header = '', ...rows] = text.trim().split('\n')
  return {
    sizeBytes,
    text,
    header: JSON.parse(header),
    events: rows.map((row) => JSON.parse(row) as Event),
  }
}

describe('recording', () => {
  it('uses the browser size, records resizes and keeps split UTF-8 characters whole', async () => {
    const bytes = Buffer.from('ы')
    const { header, events, sizeBytes, text } = await record((recording) => {
      recording.resize({ cols: 100, rows: 30 })
      recording.write(bytes.subarray(0, 1))
      recording.write(bytes.subarray(1))
      recording.resize({ cols: 120, rows: 40 })
    })
    expect(header).toMatchObject({ version: 2, width: 100, height: 30 })
    expect(events.map(([, type, data]) => [type, data])).toEqual([
      ['o', 'ы'],
      ['r', '120x40'],
    ])
    expect(sizeBytes).toBe(Buffer.byteLength(text))
  })

  it('stops growing at the size limit', async () => {
    vi.stubEnv('RECORDING_MAX_MB', '1')
    const { sizeBytes } = await record((recording) => {
      for (let index = 0; index < 40; index++) recording.write(Buffer.alloc(100_000, 'a'))
    })
    expect(sizeBytes).toBeLessThan(1.2 * 1024 * 1024)
  })

  it('reads only well-formed resize frames', () => {
    expect(parseResize(Buffer.from('{"type":"resize","cols":90,"rows":20}'))).toEqual({
      cols: 90,
      rows: 20,
    })
    expect(parseResize(Buffer.from('{"type":"ack","bytes":1}'))).toBeUndefined()
    expect(parseResize(Buffer.from('nonsense'))).toBeUndefined()
  })
})
