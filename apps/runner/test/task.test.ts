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

/* eslint-disable sonarjs/no-os-command-from-path -- runs the script as the container would */
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { cleanOutput, TASK_SCRIPT } from '../src/task.js'

const root = mkdtempSync(path.join(tmpdir(), 'task-'))
afterAll(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('task script', () => {
  it('records what the agent said and changed, without touching the index', () => {
    const [bin, work, out] = ['bin', 'work', 'out'].map((name) => path.join(root, name)) as [
      string,
      string,
      string,
    ]
    for (const directory of [bin, work, out]) mkdirSync(directory)
    // Stands in for the agent: edits a file and answers with its arguments and the prompt
    writeFileSync(
      path.join(bin, 'claude'),
      '#!/bin/sh\necho changed > notes.txt\necho "$@: $(cat)"\n',
    )
    writeFileSync(path.join(bin, 'timeout'), '#!/bin/sh\nshift\nexec "$@"\n')
    chmodSync(path.join(bin, 'claude'), 0o755)
    chmodSync(path.join(bin, 'timeout'), 0o755)
    const git = (...rest: string[]): string => execFileSync('git', ['-C', work, ...rest]).toString()
    git('init', '-q')
    writeFileSync(path.join(out, 'prompt'), '--help; rm -rf /')

    execFileSync('bash', ['-c', TASK_SCRIPT, 'bash', work, out, 'CLAUDE', 'edits', 'abc', '1'], {
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}` },
    })

    const read = (name: string): string => readFileSync(path.join(out, name), 'utf8')
    expect(read('exit')).toBe('0\n')
    expect(read('output')).toBe('-p --permission-mode acceptEdits --resume abc: --help; rm -rf /\n')
    expect(read('diff')).toContain('+changed')
    // Still untracked: the snapshot went into an index of its own
    expect(git('status', '--porcelain')).toBe('?? notes.txt\n')
  })

  it('drops terminal control sequences', () => {
    expect(cleanOutput('\u001B[32mdone\u001B[0m')).toBe('done')
  })
})
