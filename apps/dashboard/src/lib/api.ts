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

import type { TabColor } from './tab-order'
const API_BASE = ''

export interface User {
  id: string
  email: string
  displayName: string | null
  role: string
  createdAt: string
}

export interface Session {
  id: string
  userId: string
  name: string | null
  notes: string | null
  tool: string
  color: TabColor | null
  tmuxSession: string
  workspace: string | null
  lastSeenAt: string | null
  createdAt: string
}

export interface Workspace {
  id: string
  userId: string
  name: string
  path: string
  createdAt: string
}

export interface Snippet {
  id: string
  userId: string
  name: string
  command: string
  tags: string[]
  createdAt: string
}

export interface Preferences {
  terminalTheme: string
  terminalFont: string
  terminalSize: number
  cursorStyle: string
}

export interface LoginResponse {
  token: string
  user: User
}

export interface CreateSessionResponse {
  id: string
  wsUrl: string
}

export class ApiError extends Error {
  readonly status: number
  readonly body: Record<string, string>

  constructor(status: number, body: Record<string, string>) {
    super(body.message ?? body.error ?? `HTTP ${status}`)
    this.status = status
    this.body = body
  }
}

let signedOut = () => {
  // nobody listens yet
}

/** Called when the server no longer knows the session of this page. */
export function onSignedOut(listener: () => void) {
  signedOut = listener
}

// Auth is the HttpOnly session cookie, which the browser attaches to same-origin requests
async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
      ...options?.headers,
    },
  })
  if (!res.ok) {
    // The sign-in routes answer 401 for a wrong password; anywhere else it means the session is over
    if (res.status === 401 && path.startsWith('/api/')) signedOut()
    throw new ApiError(res.status, await res.json().catch(() => ({})))
  }
  return res.json()
}

export const api = {
  changePassword: (currentPassword: string, newPassword: string) =>
    fetchApi<Pick<LoginResponse, 'user'>>('/auth/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  get: <T>(path: string) => fetchApi<T>(path),

  post: <T>(path: string, body?: unknown) =>
    fetchApi<T>(path, {
      method: 'POST',
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),

  put: <T>(path: string, body?: unknown) =>
    fetchApi<T>(path, {
      method: 'PUT',
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),

  patch: <T>(path: string, body?: unknown) =>
    fetchApi<T>(path, {
      method: 'PATCH',
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),

  delete: <T>(path: string) => fetchApi<T>(path, { method: 'DELETE' }),

  login: (email: string, password: string, totpCode?: string) =>
    fetchApi<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(totpCode ? { totpCode } : {}) }),
    }),

  logout: () => fetchApi<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  getAuthConfig: () => fetchApi<{ oidc: boolean }>('/auth/config'),

  getMe: () => fetchApi<{ user: User }>('/auth/me'),

  getSessions: () => fetchApi<Session[]>('/api/v1/sessions'),

  createSession: (tool: string, templateId?: string) =>
    fetchApi<CreateSessionResponse>('/api/v1/sessions', {
      method: 'POST',
      body: JSON.stringify({ tool, templateId }),
    }),

  deleteSession: (id: string) => fetchApi<void>(`/api/v1/sessions/${id}`, { method: 'DELETE' }),

  getWorkspaces: () => fetchApi<Workspace[]>('/api/v1/workspaces'),

  createWorkspace: (name: string) =>
    fetchApi<Workspace>('/api/v1/workspaces', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  getPreferences: () => fetchApi<Preferences>('/api/v1/me/preferences'),

  updatePreferences: (prefs: Partial<Preferences>) =>
    fetchApi<Preferences>('/api/v1/me/preferences', {
      method: 'PATCH',
      body: JSON.stringify(prefs),
    }),

  getSnippets: () => fetchApi<Snippet[]>('/api/v1/snippets'),

  createSnippet: (data: { name: string; command: string; tags?: string[] }) =>
    fetchApi<Snippet>('/api/v1/snippets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteSnippet: (id: string) => fetchApi<void>(`/api/v1/snippets/${id}`, { method: 'DELETE' }),
}
