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

/**
 * What a terminal runs, chosen so that creating it again after a crash or reboot brings back what
 * can be brought back: the shell's screen and history, or the Claude Code conversation of the tab.
 */
export type Tool = 'BASH' | 'CLAUDE' | 'OPENCODE'

const SCROLLBACK = '~/.termless/scrollback'
const UUID = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

const SHELL = String.raw`f=${SCROLLBACK}/$1
if [ -s "$f" ]; then cat -s "$f"; printf '\n--- restored after a restart ---\n'; fi
exec bash -l`

// $1 is the id of this tab's conversation: resumed when Claude Code has already stored it
// shortcut: after /clear the first conversation of the tab is resumed; `claude --resume` lists all
const CLAUDE = `if compgen -G "$HOME/.claude/projects/*/$1.jsonl" >/dev/null; then
  claude --resume "$1"
else
  claude --session-id "$1"
fi
exec bash -l`

/** The shell stays after a tool exits, so the session and its scrollback survive. */
export function sessionCommand(tool: Tool, name: string): string[] {
  if (tool === 'BASH') return ['bash', '-c', SHELL, 'bash', name]
  if (tool === 'OPENCODE') return ['bash', '-lc', 'opencode; termless-status clear; exec bash -l']
  const id = UUID.exec(name)?.[0]
  return id ? ['bash', '-lc', CLAUDE, 'bash', id] : ['bash', '-lc', 'claude; exec bash -l']
}

/** Writes every terminal's last lines into the owner's home volume; a file is replaced whole. */
export const SNAPSHOT_SCRIPT = `umask 077
mkdir -p ${SCROLLBACK}
tmux list-sessions -F '#{session_name}' 2>/dev/null | while read -r s; do
  case $s in task-*) continue ;; esac
  f=${SCROLLBACK}/$s
  tmux capture-pane -p -e -S -2000 -t "=$s:" >"$f.partial" && mv "$f.partial" "$f"
done`

export const scrollbackFile = (home: string, name: string) => `${home}/.termless/scrollback/${name}`
