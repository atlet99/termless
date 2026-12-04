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

import { stripVTControlCharacters } from 'node:util'

export interface TaskSpec {
  tool: 'CLAUDE' | 'OPENCODE'
  prompt: string
  directory: string
  mode: 'edits' | 'auto'
  /** Claude Code only: a conversation to open, or to continue when `resumes`. */
  conversation?: string | undefined
  resumes?: boolean | undefined
}

export const taskSession = (id: string) => `task-${id}`
export const taskDirectory = (home: string, id: string) => `${home}/.termless/tasks/${id}`

const OUTPUT_LIMIT = 100_000
const DIFF_LIMIT = 200_000
const TIME_LIMIT_SECONDS = 3600

/** Arguments: working directory, task directory, tool, permission mode, conversation, resume. */
export const TASK_SCRIPT = String.raw`
dir=$1 out=$2 tool=$3 mode=$4 conversation=$5 resumes=$6
finish() { echo "$1" > "$out/exit"; exit 0; }
cd "$dir" 2>/dev/null || { echo "No such folder: $dir" > "$out/output"; finish 1; }
# The state of the working copy as a git tree, leaving the index of the user alone
snapshot() {
  git rev-parse --is-inside-work-tree >/dev/null 2>&1 || return 1
  index=$(mktemp -u)
  cp "$(git rev-parse --git-path index)" "$index" 2>/dev/null
  GIT_INDEX_FILE=$index git add -A >/dev/null 2>&1 && GIT_INDEX_FILE=$index git write-tree
  rm -f "$index"
}
before=$(snapshot)
case $tool in
  CLAUDE)
    permission=acceptEdits
    [ "$mode" = auto ] && permission=auto
    set --
    if [ -n "$conversation" ]; then
      if [ "$resumes" = 1 ]; then set -- --resume "$conversation"; else set -- --session-id "$conversation"; fi
    fi
    timeout ${TIME_LIMIT_SECONDS} claude -p --permission-mode "$permission" "$@" < "$out/prompt" > "$out/output" 2>&1
    ;;
  *)
    timeout ${TIME_LIMIT_SECONDS} opencode run < "$out/prompt" > "$out/output" 2>&1
    ;;
esac
code=$?
after=$(snapshot)
if [ -n "$before" ] && [ -n "$after" ]; then
  git diff --no-color --stat --patch "$before" "$after" | head -c ${DIFF_LIMIT} > "$out/diff"
fi
finish "$code"
`

export interface TaskReport {
  state: 'running' | 'finished' | 'lost'
  exitCode?: number
  output?: string
  diff?: string
}

// Colours and cursor movements mean nothing outside a terminal
export const cleanOutput = (output: string) => stripVTControlCharacters(output).slice(-OUTPUT_LIMIT)
