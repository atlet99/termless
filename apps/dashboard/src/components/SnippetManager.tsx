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
import { CARD, DeleteButton, Empty, FIELD, Item, Loading, Page, PRIMARY, LoadError } from './ui'

interface Snippet {
  id: string
  name: string
  command: string
  tags: string[]
  createdAt: string
}

export function SnippetManager() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [command, setCommand] = useState('')
  const [tags, setTags] = useState('')

  const {
    data: snippets,
    isLoading,
    isError,
    refetch,
  } = useQuery<Snippet[]>({
    queryKey: ['snippets'],
    queryFn: () => api.get('/api/v1/snippets'),
  })

  const createSnippet = useMutation({
    mutationFn: (data: { name: string; command: string; tags: string[] }) =>
      api.post('/api/v1/snippets', data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['snippets'] })
      setName('')
      setCommand('')
      setTags('')
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const deleteSnippet = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/snippets/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['snippets'] })
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  return (
    <Page title={t('snippets.title')} hint={t('snippets.hint')}>
      <form
        className={`${CARD} mb-4 grid gap-3 md:grid-cols-[1fr_2fr]`}
        onSubmit={(event) => {
          event.preventDefault()
          createSnippet.mutate({
            name: name.trim(),
            command: command.trim(),
            tags: tags
              .split(',')
              .map((tag) => tag.trim())
              .filter(Boolean),
          })
        }}
      >
        <input
          aria-label={t('snippets.name')}
          placeholder={t('snippets.name')}
          value={name}
          required
          onChange={(e) => {
            setName(e.target.value)
          }}
          className={FIELD}
        />
        <input
          aria-label={t('snippets.command')}
          placeholder={t('snippets.command')}
          value={command}
          required
          onChange={(e) => {
            setCommand(e.target.value)
          }}
          className={`${FIELD} font-mono`}
        />
        <input
          aria-label={t('snippets.tags')}
          placeholder={t('snippets.tags')}
          value={tags}
          onChange={(e) => {
            setTags(e.target.value)
          }}
          className={FIELD}
        />
        <button
          type="submit"
          disabled={!name.trim() || !command.trim() || createSnippet.isPending}
          className={`${PRIMARY} justify-self-end`}
        >
          {t('snippets.add')}
        </button>
      </form>

      {isError && <LoadError onRetry={refetch} />}
      {isLoading ? (
        <Loading />
      ) : (
        <div className="space-y-2">
          <ul className="space-y-2">
            {snippets?.map((s) => (
              <Item
                key={s.id}
                actions={
                  <DeleteButton
                    name={s.name}
                    onDelete={() => {
                      deleteSnippet.mutate(s.id)
                    }}
                  />
                }
              >
                <div className="text-sm text-[var(--color-text)]">{s.name}</div>
                <div className="mt-1 break-all text-xs font-mono text-[var(--color-accent)]">
                  {s.command}
                </div>
                {s.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {s.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-1.5 py-0.5 rounded text-xs bg-[var(--color-surface-3)] text-[var(--color-text-dim)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </Item>
            ))}
          </ul>
          {snippets?.length === 0 && <Empty>{t('snippets.empty')}</Empty>}
        </div>
      )}
    </Page>
  )
}
