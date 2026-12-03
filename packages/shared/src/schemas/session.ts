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

export const toolSchema = z.enum(['OPENCODE', 'CLAUDE', 'BASH'])

/** `image`: what the terminal image carries; otherwise a release the user chose. */
export const toolVersionSchema = z.object({
  tool: z.enum(['claude', 'opencode']),
  version: z.string().regex(/^(image|latest|(?:\d{1,5}\.){2}\d{1,5})$/, 'Unknown version'),
})

export const tabColorSchema = z.enum(['red', 'orange', 'yellow', 'green', 'blue', 'purple'])

/** Every tab of the owner, left to right. */
export const sessionOrderSchema = z.object({
  ids: z
    .array(z.string())
    .min(1)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'Repeated session'),
})

export const createSessionSchema = z.object({
  tool: toolSchema,
  name: z.string().max(100).optional(),
  workspaceId: z.string().optional(),
  /** A directory below $HOME to start in, when it is not a registered workspace. */
  directory: z
    .string()
    .refine(isHomeDirectory, 'Use a path relative to the home directory')
    .optional(),
  notes: z.string().max(200).optional(),
  templateId: z.string().optional(),
})

export const sessionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string().nullable(),
  notes: z.string().nullable(),
  tool: toolSchema,
  tmuxSession: z.string(),
  lastSeenAt: z.string().nullable(),
  createdAt: z.string(),
})

export const sessionListSchema = z.array(sessionSchema)

export const recordingSchema = z.object({
  id: z.string(),
  userId: z.string(),
  sessionId: z.string().nullable(),
  title: z.string().nullable(),
  filePath: z.string(),
  duration: z.number().nullable(),
  sizeBytes: z.number(),
  createdAt: z.string(),
})

export const execCommandSchema = z.object({
  command: z.string().min(1).max(10_000),
})

export const patchSessionSchema = z.object({
  name: z.string().max(100).optional(),
  notes: z.string().max(200).optional(),
  color: tabColorSchema.nullable().optional(),
})

export type TabColor = z.infer<typeof tabColorSchema>
export type CreateSessionInput = z.infer<typeof createSessionSchema>
export type Session = z.infer<typeof sessionSchema>
export type Recording = z.infer<typeof recordingSchema>
export type ExecCommandInput = z.infer<typeof execCommandSchema>
export type PatchSessionInput = z.infer<typeof patchSessionSchema>
