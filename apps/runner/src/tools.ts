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

import { ensureContainer, exec, RunnerError } from './docker.js'
import { serialized } from './lock.js'

export const TOOLS = {
  claude: '@anthropic-ai/claude-code',
  opencode: 'opencode-ai',
} as const

export type ToolName = keyof typeof TOOLS

const INSTALL_TIMEOUT_MS = 10 * 60 * 1000
const LISTED_VERSIONS = 30

/*
 * Arguments: tool, package, version. The chosen release lives in its own directory and is switched
 * to with one rename, after it proved to run: a failed download leaves the previous one in place.
 */
export const APPLY = `
set -eu
tool=$1 package=$2 version=$3
base="$HOME/.termless/tools/$tool"
link="$HOME/.local/bin/$tool"
# No "exit": leaving a login shell runs ~/.bash_logout, whose status would become ours
if [ "$version" = image ]; then
  case $(readlink "$link" 2>/dev/null) in "$base"/*) rm -f "$link" ;; esac
  rm -rf "$base"
else
  target="$base/$version"
  if [ ! -x "$target/bin/$tool" ]; then
    rm -rf "$target" "$target.partial"
    npm install --global --prefix "$target.partial" --no-fund --no-audit "$package@$version"
    "$target.partial/bin/$tool" --version >/dev/null
    mv "$target.partial" "$target"
  fi
  mkdir -p "$HOME/.local/bin"
  ln -sfn "$target/bin/$tool" "$link.new"
  mv -T "$link.new" "$link"
  find "$base" -mindepth 1 -maxdepth 1 ! -name "$version" -exec rm -rf {} +
fi
`

const inShell = (userId: string, script: string, ...parameters: string[]) =>
  // A login shell: the same PATH and npm settings as the user's terminal
  exec(userId, ['bash', '-lc', script, 'termless', ...parameters], INSTALL_TIMEOUT_MS)

/** Installed and available versions; the list comes from npm through the egress proxy. */
export async function listTools(userId: string) {
  await ensureContainer(userId)
  const entries = await Promise.all(
    Object.entries(TOOLS).map(async ([tool, name]) => {
      const installed = await inShell(userId, '"$1" --version', tool)
      const published = await inShell(userId, 'npm view "$1" versions --json', name).catch(
        () => '[]',
      )
      const versions = (JSON.parse(published) as string[])
        .filter((version) => /^\d+\.\d+\.\d+$/.test(version))
        .slice(-LISTED_VERSIONS)
        .toReversed()
      return { tool, installed: /(?:\d{1,5}\.){2}\d{1,5}/.exec(installed)?.[0] ?? '', versions }
    }),
  )
  return { tools: entries }
}

/** Makes `version` the one the user's terminals run and returns it ("latest" resolved). */
export async function applyTool(userId: string, tool: ToolName, version: string) {
  await ensureContainer(userId)
  const name = TOOLS[tool]
  let exact = version
  if (version === 'latest') {
    const found = await inShell(userId, 'npm view "$1" version', name)
    exact = found.trim()
    if (!/^\d+\.\d+\.\d+$/.test(exact)) throw new RunnerError(502, 'Cannot look up the release')
  }
  await serialized(`tools:${userId}`, () => inShell(userId, APPLY, tool, name, exact))
  return { version: exact }
}
