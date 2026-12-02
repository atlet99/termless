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

import { z } from 'zod'

// The name becomes a directory in the user's home, so it is restricted
const workspaceNameSchema = z.string().regex(/^[\w-]{1,100}$/, 'Use letters, digits, - and _')

export const createWorkspaceSchema = z.object({
  name: workspaceNameSchema,
})

export const cloneWorkspaceSchema = z.object({
  url: z.url().or(z.string().regex(/^git@\S+$/)),
  name: workspaceNameSchema,
})

export const workspaceSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  path: z.string(),
  createdAt: z.string(),
})

export const workspaceListSchema = z.array(workspaceSchema)

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>
export type Workspace = z.infer<typeof workspaceSchema>
