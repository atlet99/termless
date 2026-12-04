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

import { isHomeDirectory } from './template-fields.js'

export const createTaskSchema = z.object({
  tool: z.enum(['CLAUDE', 'OPENCODE']),
  prompt: z.string().trim().min(1).max(20_000),
  directory: z.string().refine(isHomeDirectory, 'Use a path relative to the home directory'),
  /**
   * Claude Code only: `edits` changes files and refuses everything that would ask, `auto` also runs
   * what Claude Code's own safety check lets through.
   */
  mode: z.enum(['edits', 'auto']).default('edits'),
  /** A finished Claude Code task whose conversation and folder the new one takes over. */
  follows: z.string().optional(),
})

export type CreateTaskInput = z.infer<typeof createTaskSchema>
