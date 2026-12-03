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

import { api } from './api'

/** Where a new terminal starts; nothing means the home directory. */
export type Place =
  | { directory: string }
  | { workspaceId: string }
  | { create: string }
  | { clone: string; folder: string }

/** The directory `git clone` would choose, reduced to what a workspace name allows. */
export function repositoryFolder(url: string): string {
  const last = url.trim().replace(/\/+$/, '').split(/[/:]/).at(-1) ?? ''
  return last
    .replace(/\.git$/, '')
    .replaceAll(/[^\w-]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 100)
}

/** Makes or clones the folder if asked, and says how a session refers to it. */
export async function preparePlace(place: Place | undefined) {
  if (!place) return {}
  if ('directory' in place) return { directory: place.directory }
  if ('workspaceId' in place) return { workspaceId: place.workspaceId }
  const workspace =
    'clone' in place
      ? await api.post<{ id: string }>('/api/v1/workspaces/clone', {
          url: place.clone,
          name: place.folder,
        })
      : await api.post<{ id: string }>('/api/v1/workspaces', { name: place.create })
  return { workspaceId: workspace.id }
}
