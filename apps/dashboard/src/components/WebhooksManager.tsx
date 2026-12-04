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
import { CARD, DeleteButton, Empty, FIELD, Item, Page, PRIMARY, LoadError } from './ui'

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

export function WebhooksManager() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState<string[]>([])
  const [secret, setSecret] = useState('')

  const {
    data: webhooks,
    isError,
    refetch,
  } = useQuery({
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
    <Page title={t('webhooks.title')} hint={t('webhooks.hint')}>
      <form
        className={`${CARD} mb-4 flex flex-col gap-3`}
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
          className={`${FIELD} font-mono`}
          onChange={(event) => {
            setUrl(event.target.value)
          }}
        />
        <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
          <legend className="text-xs text-[var(--color-text-dim)] mb-2">
            {t('webhooks.events')}
          </legend>
          {EVENTS.map((name) => (
            <label
              key={name}
              className="flex items-center gap-1.5 text-xs font-mono text-[var(--color-text)]"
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
          className={`${PRIMARY} self-end`}
          disabled={events.length === 0 || create.isPending}
        >
          {t('webhooks.add')}
        </button>
      </form>

      {secret && (
        <label className="block mb-4 text-xs text-[var(--color-yellow)]">
          {t('webhooks.secretOnce')}
          <input
            readOnly
            value={secret}
            className={`${FIELD} mt-1 font-mono`}
            onFocus={(event) => {
              event.target.select()
            }}
          />
        </label>
      )}

      {isError && <LoadError onRetry={refetch} />}

      <div className="space-y-2">
        <ul className="space-y-2">
          {webhooks?.map((webhook) => (
            <Item
              key={webhook.id}
              actions={
                <DeleteButton
                  name={webhook.url}
                  onDelete={() => {
                    remove.mutate(webhook.id)
                  }}
                />
              }
            >
              <div className="break-all text-sm font-mono text-[var(--color-text)]">
                {webhook.url}
              </div>
              <div className="mt-1 text-xs text-[var(--color-text-dim)]">
                {webhook.events.join(', ')}
              </div>
              {webhook.failing && (
                <div className="mt-1 text-xs text-[var(--color-red)]">{t('webhooks.failing')}</div>
              )}
            </Item>
          ))}
        </ul>
        {webhooks?.length === 0 && <Empty>{t('webhooks.empty')}</Empty>}
      </div>
    </Page>
  )
}
