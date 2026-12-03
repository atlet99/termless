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

/**
 * Offers to replace the user's container. Without `always` it shows only while a newer image waits.
 */
export function EnvironmentUpdate({ always = false }: { always?: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { data } = useQuery<{ outdated: boolean }>({
    queryKey: ['environment'],
    queryFn: () => api.get('/api/v1/me/environment'),
    staleTime: 60_000,
  })
  const restart = useMutation({
    mutationFn: () => api.post('/api/v1/me/environment/restart'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['environment'] })
      toast.success(t('environment.restarted'))
    },
    onError: (error: Error) => {
      toast.error(error.message)
    },
  })
  const outdated = data?.outdated === true
  if (!always && !outdated) return null

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl p-3 mb-4 bg-[var(--color-surface-2)] border border-[var(--color-border)]">
      <p className="flex-1 min-w-48 text-sm text-[var(--color-text)]">
        {t(outdated ? 'environment.outdated' : 'environment.hint')}
      </p>
      <button
        type="button"
        disabled={restart.isPending}
        onClick={() => {
          if (window.confirm(t('environment.confirm'))) restart.mutate()
        }}
        className="rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-50 bg-[var(--color-accent)] text-[var(--color-text-inverse)]"
      >
        {t(outdated ? 'environment.update' : 'environment.restart')}
      </button>
    </div>
  )
}
