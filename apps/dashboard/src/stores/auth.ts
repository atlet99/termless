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

import { create } from 'zustand'
import { api, onSignedOut } from '../lib/api'

interface AuthUser {
  id: string
  email: string
  displayName: string | null
  role: string
  mustChangePassword?: boolean
}

interface AuthState {
  user: AuthUser | null
  ready: boolean
  /** The sign-in page says why it is shown. */
  expired: boolean
  setUser: (user: AuthUser) => void
  hydrate: () => Promise<void>
  logout: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  ready: false,
  expired: false,
  setUser: (user) => {
    set({ user, expired: false })
  },
  hydrate: async () => {
    try {
      const { user } = await api.getMe()
      set({ user, ready: true })
    } catch {
      set({ user: null, ready: true })
    }
  },
  logout: async () => {
    await api.logout().catch(() => {
      // the local state is cleared anyway
    })
    set({ user: null, expired: false })
  },
}))

onSignedOut(() => {
  // The address stays: signing in again returns to the same place
  if (useAuthStore.getState().user) useAuthStore.setState({ user: null, expired: true })
})
