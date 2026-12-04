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
import { repositoryFolder } from '../lib/session-place'
import {
  CARD,
  CHIP,
  DeleteButton,
  Empty,
  FIELD,
  Item,
  Loading,
  Page,
  PRIMARY,
  LoadError,
} from './ui'

interface Workspace {
  id: string
  name: string
  path: string
  createdAt: string
}

interface WorkspaceManagerProps {
  /** Opens a terminal that starts in the workspace. */
  onOpen?: (id: string, name: string) => void
}

export function WorkspaceManager({ onOpen }: WorkspaceManagerProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [cloneUrl, setCloneUrl] = useState('')
  const [cloneName, setCloneName] = useState('')
  const [newName, setNewName] = useState('')

  const {
    data: workspaces,
    isLoading,
    isError,
    refetch,
  } = useQuery<Workspace[]>({
    queryKey: ['workspaces'],
    queryFn: () => api.get('/api/v1/workspaces'),
  })

  const createWorkspace = useMutation({
    mutationFn: (name: string) => api.post('/api/v1/workspaces', { name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['workspaces'] })
      setNewName('')
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const cloneWorkspace = useMutation({
    mutationFn: ({ url, name }: { url: string; name: string }) =>
      api.post('/api/v1/workspaces/clone', { url, name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['workspaces'] })
      setCloneUrl('')
      setCloneName('')
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const deleteWorkspace = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/workspaces/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['workspaces'] })
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  return (
    <Page title={t('workspaces.title')} hint={t('workspaces.hint')}>
      <form
        className={`${CARD} mb-3 flex flex-col gap-3 md:flex-row`}
        onSubmit={(event) => {
          event.preventDefault()
          createWorkspace.mutate(newName.trim())
        }}
      >
        <input
          aria-label={t('workspaces.newName')}
          placeholder={t('workspaces.newName')}
          value={newName}
          required
          pattern="[A-Za-z0-9_\-]{1,100}"
          title={t('session.folderRule')}
          onChange={(e) => {
            setNewName(e.target.value)
          }}
          className={`${FIELD} flex-1`}
        />
        <button
          type="submit"
          disabled={!newName.trim() || createWorkspace.isPending}
          className={PRIMARY}
        >
          {t('workspaces.create')}
        </button>
      </form>

      <form
        className={`${CARD} mb-4 flex flex-col gap-3 md:flex-row`}
        onSubmit={(event) => {
          event.preventDefault()
          cloneWorkspace.mutate({ url: cloneUrl.trim(), name: cloneName.trim() })
        }}
      >
        <input
          aria-label={t('workspaces.gitUrl')}
          placeholder={t('workspaces.gitUrl')}
          value={cloneUrl}
          required
          onChange={(e) => {
            // The folder is named after the repository until the user types another name
            if (cloneName === repositoryFolder(cloneUrl))
              setCloneName(repositoryFolder(e.target.value))
            setCloneUrl(e.target.value)
          }}
          className={`${FIELD} flex-1 font-mono`}
        />
        <input
          aria-label={t('workspaces.name')}
          placeholder={t('workspaces.name')}
          value={cloneName}
          required
          pattern="[A-Za-z0-9_\-]{1,100}"
          title={t('session.folderRule')}
          onChange={(e) => {
            setCloneName(e.target.value)
          }}
          className={`${FIELD} md:w-48 md:flex-none`}
        />
        <button
          type="submit"
          disabled={!cloneUrl.trim() || !cloneName.trim() || cloneWorkspace.isPending}
          className={PRIMARY}
        >
          {t(cloneWorkspace.isPending ? 'session.cloning' : 'workspaces.clone')}
        </button>
      </form>

      {isError && <LoadError onRetry={refetch} />}
      {isLoading ? (
        <Loading />
      ) : (
        <div className="space-y-2">
          <ul className="space-y-2">
            {workspaces?.map((ws) => (
              <Item
                key={ws.id}
                actions={
                  <>
                    {onOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpen(ws.id, ws.name)
                        }}
                        className={CHIP}
                      >
                        {t('workspaces.open')}
                      </button>
                    )}
                    <DeleteButton
                      name={ws.name}
                      onDelete={() => {
                        deleteWorkspace.mutate(ws.id)
                      }}
                    />
                  </>
                }
              >
                <div className="text-sm text-[var(--color-text)]">{ws.name}</div>
                <div className="mt-1 text-xs font-mono text-[var(--color-text-dim)]">
                  ~/{ws.name}
                </div>
              </Item>
            ))}
          </ul>
          {workspaces?.length === 0 && <Empty>{t('workspaces.empty')}</Empty>}
        </div>
      )}
    </Page>
  )
}
