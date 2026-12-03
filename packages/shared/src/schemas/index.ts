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

export * from './auth.js'
export * from './session.js'
export * from './workspace.js'
export {
  roleSchema,
  userSchema,
  updateUserRoleSchema,
  userListSchema,
  sessionTemplateSchema,
  createSessionTemplateSchema,
  updateSessionTemplateSchema,
  type User,
  type UpdateUserRoleInput,
  type SessionTemplate,
  type CreateSessionTemplateInput,
  type UpdateSessionTemplateInput,
} from './user.js'

// Re-export recording types from session.js
export { recordingSchema, type Recording } from './session.js'
export { isHomeDirectory, parseEnvList } from './template-fields.js'
export { createTaskSchema, type CreateTaskInput } from './task.js'
