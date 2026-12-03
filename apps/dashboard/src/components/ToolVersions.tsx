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
import { api } from '../lib/api'

interface Tool {
  tool: 'claude' | 'opencode'
  installed: string
  chosen: string
  versions: string[]
}

const LABELS = { claude: 'Claude Code', opencode: 'opencode' }

function ToolRow({ entry }: { entry: Tool }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [version, setVersion] = useState(entry.chosen)
  const apply = useMutation({
    mutationFn: () => api.put('/api/v1/me/tools', { tool: entry.tool, version }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tools'] }),
  })
  const options = ['image', 'latest', ...new Set([entry.chosen, ...entry.versions])].filter(
    (value, index, all) => all.indexOf(value) === index,
  )
  const id = `tool-${entry.tool}`

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm text-[var(--color-text)]">
        {LABELS[entry.tool]}{' '}
        <span className="text-[var(--color-text-dim)]">
          {t('tools.installed', { version: entry.installed })}
        </span>
      </label>
      <div className="flex gap-2">
        <select
          id={id}
          value={version}
          onChange={(event) => {
            setVersion(event.target.value)
          }}
          className="flex-1 px-3 py-2 rounded-lg text-sm"
          style={{
            background: 'var(--color-surface-2)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text)',
          }}
        >
          {options.map((value) => (
            <option key={value} value={value}>
              {value === 'image' || value === 'latest' ? t(`tools.${value}`) : value}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={apply.isPending}
          onClick={() => {
            apply.mutate()
          }}
          className="px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
          style={{ background: 'var(--color-accent)', color: 'var(--color-bg)' }}
        >
          {apply.isPending ? t('tools.installing') : t('tools.apply')}
        </button>
      </div>
      {apply.error && (
        <p role="alert" className="text-xs text-[var(--color-red)] break-words">
          {apply.error.message}
        </p>
      )}
    </div>
  )
}

export function ToolVersions() {
  const { t } = useTranslation()
  const { data, error, isLoading } = useQuery({
    queryKey: ['tools'],
    queryFn: () => api.get<{ tools: Tool[] }>('/api/v1/me/tools'),
  })
  if (isLoading)
    return <p className="text-sm text-[var(--color-text-dim)]">{t('common.loading')}</p>
  if (error) return <p className="text-sm text-[var(--color-red)]">{error.message}</p>
  return (
    <div className="space-y-3">
      {data?.tools.map((entry) => (
        <ToolRow key={`${entry.tool}:${entry.chosen}`} entry={entry} />
      ))}
      <p className="text-xs text-[var(--color-text-dim)]">{t('tools.hint')}</p>
    </div>
  )
}
