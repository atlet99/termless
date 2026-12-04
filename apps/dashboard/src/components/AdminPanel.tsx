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

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { LoadError } from './ui'

interface User {
  id: string
  email: string
  displayName: string | null
  role: string
  createdAt: string
  totpVerified?: boolean
}

const ROLES = ['VIEWER', 'DEVELOPER', 'OPERATOR', 'ADMIN'] as const

const selectStyle = {
  background: 'var(--color-surface-2)',
  border: '1px solid var(--color-border)',
  color: 'var(--color-text)',
}

export function AdminPanel() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()

  const {
    data: users,
    isLoading,
    isError,
    refetch,
  } = useQuery<User[]>({
    queryKey: ['admin-users'],
    queryFn: () => api.get('/api/v1/admin/users'),
  })

  const updateRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      api.put(`/api/v1/admin/users/${userId}/role`, { role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const deleteUser = useMutation({
    mutationFn: (userId: string) => api.delete(`/api/v1/admin/users/${userId}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const forceLogout = useMutation({
    mutationFn: (userId: string) => api.delete(`/api/v1/admin/users/${userId}/sessions`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const resetTotp = useMutation({
    mutationFn: (userId: string) => api.post(`/api/v1/admin/users/${userId}/totp/reset`),
    onSuccess: () => {
      toast.success(t('admin.totpReset'))
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  return (
    <div>
      <h1 className="text-lg font-semibold text-[var(--color-text)] mb-6">{t('admin.title')}</h1>

      {isError && <LoadError onRetry={refetch} />}
      {isLoading ? (
        <p className="text-[var(--color-text-dim)] text-sm">{t('common.loading')}</p>
      ) : (
        <div className="space-y-2">
          {users?.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl transition-colors hover:border-[var(--color-accent)]"
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
              }}
            >
              <div className="flex-1 min-w-0 break-all">
                <div className="text-sm text-[var(--color-text)]">{u.displayName ?? u.email}</div>
                <div className="text-xs text-[var(--color-text-dim)]">{u.email}</div>
                <div className="text-xs text-[var(--color-text-muted)] font-mono mt-1">
                  {u.id} · {new Date(u.createdAt).toLocaleDateString(i18n.language)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={u.role}
                  onChange={(e) => {
                    updateRole.mutate({ userId: u.id, role: e.target.value })
                  }}
                  className="rounded-md px-2 py-1 text-xs"
                  style={selectStyle}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    forceLogout.mutate(u.id)
                  }}
                  className="text-xs border border-[var(--color-border)] rounded-full px-3 py-1 text-[var(--color-text-dim)] hover:border-[var(--color-red)] hover:text-[var(--color-red)] transition-colors"
                >
                  {t('admin.forceLogout')}
                </button>
                {u.totpVerified && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(t('admin.confirmTotpReset', { email: u.email }))) {
                        resetTotp.mutate(u.id)
                      }
                    }}
                    className="text-xs border border-[var(--color-border)] rounded-full px-3 py-1 text-[var(--color-text-dim)] hover:border-[var(--color-red)] hover:text-[var(--color-red)] transition-colors"
                  >
                    {t('admin.resetTotp')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(t('admin.confirmDelete', { email: u.email }))) {
                      deleteUser.mutate(u.id)
                    }
                  }}
                  className="text-xs border border-[var(--color-red)] rounded-full px-3 py-1 text-[var(--color-red)]"
                >
                  {t('common.delete')}
                </button>
              </div>
            </div>
          ))}
          {users?.length === 0 && (
            <p className="text-[var(--color-text-dim)] text-sm">{t('admin.empty')}</p>
          )}
        </div>
      )}
    </div>
  )
}
