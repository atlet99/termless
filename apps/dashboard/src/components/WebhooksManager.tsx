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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { api } from '../lib/api'

const EVENTS = [
  'session.created',
  'session.terminated',
  'session.shared',
  'recording.completed',
  'workspace.created',
  'workspace.deleted',
  'auth.login',
] as const

interface Webhook {
  id: string
  url: string
  events: string[]
  failing: boolean
}

const FIELD =
  'w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-md px-3 py-2 text-sm font-mono text-[var(--color-text)] outline-none focus:border-[var(--color-accent)]'
const BUTTON =
  'px-4 py-2 text-xs border border-[var(--color-border)] rounded-full text-[var(--color-text)] hover:border-[var(--color-accent)] transition-colors disabled:opacity-50 cursor-pointer'

export function WebhooksManager() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState<string[]>([])
  const [secret, setSecret] = useState('')

  const { data: webhooks } = useQuery({
    queryKey: ['webhooks'],
    queryFn: () => api.get<Webhook[]>('/api/v1/webhooks'),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['webhooks'] })
  const report = (error: Error) => {
    toast.error(error.message)
  }

  const create = useMutation({
    mutationFn: () => api.post<{ secret: string }>('/api/v1/webhooks', { url, events }),
    onSuccess: (created) => {
      setSecret(created.secret)
      setUrl('')
      setEvents([])
      void refresh()
    },
    onError: report,
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/webhooks/${id}`),
    onSuccess: () => void refresh(),
    onError: report,
  })

  return (
    <div>
      <h1 className="text-lg font-semibold text-[var(--color-text)] mb-6">{t('webhooks.title')}</h1>

      <form
        className="mb-6 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          create.mutate()
        }}
      >
        <input
          type="url"
          required
          value={url}
          placeholder="https://example.com/hook"
          aria-label="URL"
          className={FIELD}
          onChange={(event) => {
            setUrl(event.target.value)
          }}
        />
        <fieldset className="flex flex-wrap gap-3">
          <legend className="text-xs text-[var(--color-text-dim)] mb-1">
            {t('webhooks.events')}
          </legend>
          {EVENTS.map((name) => (
            <label
              key={name}
              className="flex items-center gap-1.5 text-xs text-[var(--color-text)]"
            >
              <input
                type="checkbox"
                checked={events.includes(name)}
                onChange={(event) => {
                  const { checked } = event.target
                  setEvents((list) =>
                    checked ? [...list, name] : list.filter((item) => item !== name),
                  )
                }}
              />
              {name}
            </label>
          ))}
        </fieldset>
        <button
          type="submit"
          className={`${BUTTON} self-start`}
          disabled={events.length === 0 || create.isPending}
        >
          {t('webhooks.add')}
        </button>
      </form>

      {secret && (
        <label className="block mb-6 text-xs text-[var(--color-yellow)]">
          {t('webhooks.secretOnce')}
          <input
            readOnly
            value={secret}
            className={`${FIELD} mt-1`}
            onFocus={(event) => {
              event.target.select()
            }}
          />
        </label>
      )}

      <div className="space-y-2">
        {webhooks?.map((webhook) => (
          <div
            key={webhook.id}
            className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]"
          >
            <div className="min-w-0">
              <div className="text-sm font-mono text-[var(--color-text)] truncate">
                {webhook.url}
              </div>
              <div className="text-xs text-[var(--color-text-dim)] mt-1">
                {webhook.events.join(', ')}
              </div>
              {webhook.failing && (
                <div className="text-xs text-[var(--color-red)] mt-1">{t('webhooks.failing')}</div>
              )}
            </div>
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                remove.mutate(webhook.id)
              }}
            >
              {t('common.delete')}
            </button>
          </div>
        ))}
        {webhooks?.length === 0 && (
          <p className="text-[var(--color-text-dim)] text-sm">{t('webhooks.empty')}</p>
        )}
      </div>
    </div>
  )
}
