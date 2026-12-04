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
import { DeleteButton, Empty, Item, Loading, Page, QUIET, LoadError } from './ui'
import { RecordingPlayer } from './RecordingPlayer'

interface Recording {
  id: string
  userId: string
  sessionId: string | null
  title: string | null
  filePath: string
  duration: number | null
  sizeBytes: number
  createdAt: string
}

export function RecordingsList() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const [playing, setPlaying] = useState<string | null>(null)

  const {
    data: recordings,
    isLoading,
    isError,
    refetch,
  } = useQuery<Recording[]>({
    queryKey: ['recordings'],
    queryFn: () => api.get('/api/v1/recordings'),
  })

  const deleteRecording = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/recordings/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recordings'] })
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const formatDuration = (seconds: number | null) => {
    if (seconds === null) return '—'
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }

  return (
    <Page title={t('recordings.title')} hint={t('recordings.hint')}>
      {playing && (
        <div className="mb-4">
          <RecordingPlayer key={playing} src={`/api/v1/recordings/${playing}/stream`} autoPlay />
        </div>
      )}

      {isError && <LoadError onRetry={refetch} />}
      {isLoading ? (
        <Loading />
      ) : (
        <div className="space-y-2">
          <ul className="space-y-2">
            {recordings?.map((rec) => {
              const title = rec.title ?? new Date(rec.createdAt).toLocaleString(i18n.language)
              return (
                <Item
                  key={rec.id}
                  actions={
                    <>
                      <button
                        type="button"
                        className={QUIET}
                        onClick={() => {
                          setPlaying((id) => (id === rec.id ? null : rec.id))
                        }}
                      >
                        {playing === rec.id ? t('common.close') : t('recordings.play')}
                      </button>
                      <a
                        href={`/api/v1/recordings/${rec.id}/stream`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={QUIET}
                      >
                        {t('recordings.download')}
                      </a>
                      <DeleteButton
                        name={title}
                        onDelete={() => {
                          setPlaying(null)
                          deleteRecording.mutate(rec.id)
                        }}
                      />
                    </>
                  }
                >
                  <div className="text-sm text-[var(--color-text)]">{title}</div>
                  <div className="flex flex-wrap gap-4 mt-1 text-xs text-[var(--color-text-dim)]">
                    <span>{formatDuration(rec.duration)}</span>
                    <span>{formatBytes(rec.sizeBytes)}</span>
                    <span>{new Date(rec.createdAt).toLocaleString(i18n.language)}</span>
                  </div>
                </Item>
              )
            })}
          </ul>
          {recordings?.length === 0 && <Empty>{t('recordings.empty')}</Empty>}
        </div>
      )}
    </Page>
  )
}
