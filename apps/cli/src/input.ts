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

const TOOLS = new Set(['OPENCODE', 'CLAUDE', 'BASH'])

/** The API expects upper case; an empty answer means a shell. */
export function parseTool(answer: string): string | undefined {
  const tool = answer.trim().toUpperCase() || 'BASH'
  return TOOLS.has(tool) ? tool : undefined
}

/** The repository's own name, reduced to what a workspace name may contain. */
export function workspaceNameFromUrl(url: string): string {
  const last = url.trim().split(/[/:]/).findLast(Boolean) ?? ''
  return last
    .replace(/\.git$/, '')
    .replaceAll(/[^\w-]/g, '-')
    .slice(0, 100)
}
