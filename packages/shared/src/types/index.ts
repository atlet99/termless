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

import type { Role } from '../roles.js'

// eslint-disable-next-line unicorn/prefer-export-from -- Role is used locally
export type { Role }

export type Tool = 'OPENCODE' | 'CLAUDE' | 'BASH'

export interface JwtPayload {
  sub: string
  email: string
  role: Role
  iat: number
  exp: number
}

export interface AuthenticatedUser {
  id: string
  email: string
  displayName: string | null
  role: Role
  /** The password was given by someone else: nothing works until the user replaces it */
  mustChangePassword?: boolean
}

export interface PaginationQuery {
  page?: number
  limit?: number
}

export interface ApiResponse<T> {
  data: T
}

export interface ApiError {
  error: string
  message: string
  statusCode: number
}
