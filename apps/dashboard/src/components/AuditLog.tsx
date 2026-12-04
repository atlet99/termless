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

import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { CARD, FIELD, LoadError, Loading, PRIMARY } from './ui'

interface AuditEntry {
  id: string
  userId: string
  user?: { email: string }
  action: string
  metadata: Record<string, unknown> | null
  ip: string | null
  createdAt: string
}

interface AuditResponse {
  data: AuditEntry[]
  pagination: { page: number; limit: number; total: number; pages: number }
}

export function AuditLog() {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const [userId, setUserId] = useState('')
  const [action, setAction] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const { data, isLoading, isError, refetch } = useQuery<AuditResponse>({
    queryKey: ['audit-logs', page, userId, action, from, to],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '50' })
      if (userId) params.set('userId', userId)
      if (action) params.set('action', action)
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      return api.get(`/api/v1/admin/audit-logs?${params.toString()}`)
    },
  })

  const escapeCsv = (value: string): string => {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replaceAll('"', '""')}"`
    }
    return value
  }

  const handleExport = async () => {
    const params = new URLSearchParams({ page: '1', limit: '10000' })
    if (userId) params.set('userId', userId)
    if (action) params.set('action', action)
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    const result = await api.get<AuditResponse>(`/api/v1/admin/audit-logs?${params.toString()}`)
    const rows = result.data.map((e) =>
      [e.createdAt, e.userId, e.action, JSON.stringify(e.metadata ?? {}), e.ip ?? '']
        .map(escapeCsv)
        .join(','),
    )
    const csv = ['timestamp,userId,action,details,ip', ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'audit-log.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const filter = (set: (value: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value)
    setPage(1)
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-lg font-semibold text-[var(--color-text)]">{t('admin.auditLog')}</h1>
        <button type="button" onClick={() => void handleExport()} className={PRIMARY}>
          {t('audit.exportCsv')}
        </button>
      </div>

      <div className={`${CARD} mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4`}>
        <label className="text-xs text-[var(--color-text-dim)]">
          {t('audit.userId')}
          <input
            value={userId}
            onChange={filter(setUserId)}
            className={`${FIELD} mt-1 font-mono`}
          />
        </label>
        <label className="text-xs text-[var(--color-text-dim)]">
          {t('audit.action')}
          <input
            value={action}
            placeholder="auth.login"
            onChange={filter(setAction)}
            className={`${FIELD} mt-1`}
          />
        </label>
        <label className="text-xs text-[var(--color-text-dim)]">
          {t('audit.from')}
          <input
            type="datetime-local"
            value={from}
            onChange={filter(setFrom)}
            className={`${FIELD} mt-1`}
          />
        </label>
        <label className="text-xs text-[var(--color-text-dim)]">
          {t('audit.to')}
          <input
            type="datetime-local"
            value={to}
            onChange={filter(setTo)}
            className={`${FIELD} mt-1`}
          />
        </label>
      </div>

      {isError && <LoadError onRetry={refetch} />}

      {isLoading ? (
        <Loading />
      ) : (
        <section
          aria-label={t('admin.auditLog')}
          // Scrolled sideways on narrow screens, also without a pointer
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolled region must take the keyboard
          tabIndex={0}
          className="overflow-auto max-h-[70vh] rounded-xl"
          style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        >
          <table className="w-full text-left text-sm">
            <thead>
              <tr
                className="sticky top-0 bg-[var(--color-surface)] text-[var(--color-text-dim)]"
                style={{ borderBottom: '1px solid var(--color-border)' }}
              >
                <th scope="col" className="p-3">
                  {t('audit.time')}
                </th>
                <th scope="col" className="p-3">
                  {t('audit.user')}
                </th>
                <th scope="col" className="p-3">
                  {t('audit.action')}
                </th>
                <th scope="col" className="p-3">
                  {t('audit.details')}
                </th>
                <th scope="col" className="p-3">
                  {t('audit.ip')}
                </th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((entry) => (
                <tr
                  key={entry.id}
                  className="text-[var(--color-text)]"
                  style={{ borderBottom: '1px solid var(--color-border-muted)' }}
                >
                  <td className="p-3 whitespace-nowrap">
                    {new Date(entry.createdAt).toLocaleString(i18n.language)}
                  </td>
                  <td className="p-3 font-mono text-xs">{entry.user?.email ?? entry.userId}</td>
                  <td className="p-3">
                    <span
                      className="rounded px-1.5 py-0.5 text-xs"
                      style={{
                        background: 'var(--color-surface-3)',
                        color: 'var(--color-text)',
                      }}
                    >
                      {entry.action}
                    </span>
                  </td>
                  <td className="p-3 font-mono text-xs text-[var(--color-text-dim)]">
                    {entry.metadata ? JSON.stringify(entry.metadata) : '—'}
                  </td>
                  <td className="p-3 text-xs text-[var(--color-text-dim)]">{entry.ip ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {data && data.pagination.pages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setPage((p) => p - 1)
            }}
            className="rounded-md px-3 py-1.5 text-sm border border-[var(--color-border)] text-[var(--color-text-dim)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition-colors disabled:opacity-50"
          >
            Prev
          </button>
          <span className="text-sm text-[var(--color-text-dim)]">
            {page} / {data.pagination.pages}
          </span>
          <button
            type="button"
            disabled={page >= data.pagination.pages}
            onClick={() => {
              setPage((p) => p + 1)
            }}
            className="rounded-md px-3 py-1.5 text-sm border border-[var(--color-border)] text-[var(--color-text-dim)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition-colors disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
