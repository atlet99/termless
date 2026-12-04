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

interface EnvVar {
  id: string
  name: string
  maskedValue: string
  createdAt: string
  updatedAt: string
}

export function EnvVarsManager() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [showValue, setShowValue] = useState(false)

  const {
    data: envVars,
    isLoading,
    isError,
    refetch,
  } = useQuery<EnvVar[]>({
    queryKey: ['env-vars'],
    queryFn: () => api.get<{ data: EnvVar[] }>('/api/v1/env-vars').then((r) => r.data),
  })

  const upsertEnvVar = useMutation({
    mutationFn: (data: { name: string; value: string }) => api.post('/api/v1/env-vars', data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['env-vars'] })
      setName('')
      setValue('')
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const deleteEnvVar = useMutation({
    mutationFn: (varName: string) => api.delete(`/api/v1/env-vars/${encodeURIComponent(varName)}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['env-vars'] })
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  return (
    <Page title={t('envVars.title')} hint={t('envVars.encrypted')}>
      <form
        className={`${CARD} mb-4 flex flex-col gap-3 md:flex-row`}
        onSubmit={(event) => {
          event.preventDefault()
          upsertEnvVar.mutate({ name: name.trim(), value: value.trim() })
        }}
      >
        <input
          aria-label={t('envVars.name')}
          placeholder={t('envVars.name')}
          value={name}
          required
          autoComplete="off"
          onChange={(e) => {
            setName(e.target.value.toUpperCase())
          }}
          className={`${FIELD} font-mono md:w-80 md:flex-none`}
        />
        <div className="relative flex-1">
          <input
            type={showValue ? 'text' : 'password'}
            aria-label={t('envVars.value')}
            placeholder={t('envVars.value')}
            value={value}
            required
            autoComplete="off"
            onChange={(e) => {
              setValue(e.target.value)
            }}
            className={`${FIELD} font-mono pr-20`}
          />
          <button
            type="button"
            onClick={() => {
              setShowValue(!showValue)
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs text-[var(--color-text-dim)] hover:text-[var(--color-text)]"
          >
            {t(showValue ? 'common.hide' : 'common.show')}
          </button>
        </div>
        <button
          type="submit"
          disabled={!name.trim() || !value.trim() || upsertEnvVar.isPending}
          className={PRIMARY}
        >
          {t('envVars.save')}
        </button>
      </form>

      {isError && <LoadError onRetry={refetch} />}
      {isLoading ? (
        <Loading />
      ) : (
        <div className="space-y-2">
          <ul className="space-y-2">
            {envVars?.map((v) => (
              <Item
                key={v.id}
                actions={
                  <DeleteButton
                    name={v.name}
                    onDelete={() => {
                      deleteEnvVar.mutate(v.name)
                    }}
                  />
                }
              >
                <div className="break-all text-sm font-mono text-[var(--color-text)]">{v.name}</div>
                <div className="mt-1 text-xs font-mono text-[var(--color-text-dim)]">
                  {v.maskedValue}
                </div>
              </Item>
            ))}
          </ul>
          {envVars?.length === 0 && <Empty>{t('envVars.empty')}</Empty>}
        </div>
      )}
    </Page>
  )
}
