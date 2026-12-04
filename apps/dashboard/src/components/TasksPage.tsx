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
import { Empty, QUIET, LoadError } from './ui'
import { CopyButton } from './CopyButton'
import { DiffView } from './DiffView'
import { ToolBadge } from './ToolBadge'
import type { SyntheticEvent } from 'react'

interface Task {
  id: string
  tool: string
  prompt: string
  directory: string
  mode: string
  conversation?: string | null
  status: 'queued' | 'running' | 'done' | 'failed'
  createdAt: string
  result?: string | null
  diff?: string | null
}

const STATUS_COLORS: Record<Task['status'], string> = {
  queued: 'var(--color-text-dim)',
  running: 'var(--color-accent)',
  done: 'var(--color-green)',
  failed: 'var(--color-red)',
}

const FIELD =
  'rounded-lg px-3 py-2 text-sm bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text)]'
const CARD = 'rounded-xl p-4 bg-[var(--color-surface)] border border-[var(--color-border)]'

const EXAMPLES = ['tasks.exampleExplain', 'tasks.exampleTests', 'tasks.exampleReview']

const open = (task: Task) => task.status === 'queued' || task.status === 'running'

interface TaskDetailsProps {
  task: Task
  onReuse: (task: Task) => void
  onContinue: (task: Task) => void
}

function TaskDetails({ task, onReuse, onContinue }: TaskDetailsProps) {
  const { t } = useTranslation()
  const { data } = useQuery<Task>({
    queryKey: ['task', task.id, task.status],
    queryFn: () => api.get(`/api/v1/tasks/${task.id}`),
  })
  if (!data) return <p className="text-sm text-[var(--color-text-dim)]">{t('common.loading')}</p>
  return (
    <div className="mt-3 space-y-3">
      <pre className="whitespace-pre-wrap break-words text-xs font-mono text-[var(--color-text-dim)]">
        {data.prompt}
      </pre>
      <button
        type="button"
        onClick={() => {
          onReuse(data)
        }}
        className="text-xs rounded-full px-3 py-1 border border-[var(--color-border)] text-[var(--color-text-dim)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
      >
        {t('tasks.reuse')}
      </button>
      {!open(data) && (data.conversation ?? '') !== '' && (
        <button
          type="button"
          onClick={() => {
            onContinue(data)
          }}
          className="ml-2 text-xs rounded-full px-3 py-1 bg-[var(--color-accent)] text-[var(--color-text-inverse)]"
        >
          {t('tasks.continue')}
        </button>
      )}
      {open(data) ? (
        <p className="text-sm text-[var(--color-text-dim)]">{t(`tasks.${data.status}Hint`)}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-[var(--color-text)]">{t('tasks.result')}</h3>
            {(data.result ?? '') !== '' && (
              <CopyButton text={data.result ?? ''} what={t('tasks.result')} />
            )}
          </div>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg p-3 text-xs font-mono bg-[var(--color-bg)] text-[var(--color-text)]">
            {(data.result ?? '') === '' ? t('tasks.noResult') : data.result}
          </pre>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-[var(--color-text)]">{t('tasks.changes')}</h3>
            {(data.diff ?? '') !== '' && (
              <CopyButton text={data.diff ?? ''} what={t('tasks.changes')} />
            )}
          </div>
          {data.diff ? (
            <DiffView diff={data.diff} />
          ) : (
            <p className="text-sm text-[var(--color-text-dim)]">{t('tasks.noChanges')}</p>
          )}
        </>
      )}
    </div>
  )
}

export function TasksPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [tool, setTool] = useState('CLAUDE')
  const [mode, setMode] = useState('edits')
  const [directory, setDirectory] = useState('')
  const [prompt, setPrompt] = useState('')
  const [shown, setShown] = useState<string | null>(null)
  const [followed, setFollowed] = useState<Task | null>(null)

  const {
    data: tasks,
    isError,
    refetch,
  } = useQuery<Task[]>({
    queryKey: ['tasks'],
    queryFn: () => api.get('/api/v1/tasks'),
    // Quick while something is open, silent otherwise
    refetchInterval: (query) => (query.state.data?.some(open) ? 4000 : false),
  })
  const { data: folders } = useQuery<string[]>({
    queryKey: ['folders'],
    queryFn: () => api.get('/api/v1/folders'),
    // A folder just cloned in a terminal belongs in the list
    staleTime: 0,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['tasks'] })
  const fail = (error: Error) => {
    toast.error(error.message)
  }
  const add = useMutation({
    mutationFn: () =>
      api.post('/api/v1/tasks', {
        tool,
        mode,
        directory,
        prompt,
        ...(followed && { follows: followed.id }),
      }),
    onSuccess: () => {
      setPrompt('')
      setFollowed(null)
      void refresh()
    },
    onError: fail,
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/tasks/${id}`),
    onSuccess: () => void refresh(),
    onError: fail,
  })

  const write = () => {
    document.querySelector<HTMLTextAreaElement>('textarea')?.focus()
  }
  const follow = (task: Task) => {
    setFollowed(task)
    setTool(task.tool)
    setMode(task.mode)
    setDirectory(task.directory)
    setPrompt('')
    write()
  }

  const reuse = (task: Task) => {
    setFollowed(null)
    setTool(task.tool)
    setMode(task.mode)
    setDirectory(task.directory)
    setPrompt(task.prompt)
    write()
  }

  return (
    <div className="max-w-4xl">
      <h1 className="text-lg font-semibold text-[var(--color-text)] mb-1">{t('tasks.title')}</h1>
      <p className="mb-4 text-sm text-[var(--color-text-dim)]">{t('tasks.intro')}</p>

      <form
        className={`${CARD} mb-6 space-y-3`}
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          add.mutate()
        }}
      >
        {followed && (
          <p className="flex items-center gap-2 text-sm text-[var(--color-accent)]">
            <span className="min-w-0 flex-1 truncate">
              {t('tasks.following', { prompt: followed.prompt })}
            </span>
            <button
              type="button"
              aria-label={t('common.cancel')}
              onClick={() => {
                setFollowed(null)
              }}
              className="w-6 h-6 text-[var(--color-text-dim)] hover:text-[var(--color-text)]"
            >
              &times;
            </button>
          </p>
        )}
        <textarea
          aria-label={t('tasks.prompt')}
          placeholder={t('tasks.prompt')}
          value={prompt}
          required
          maxLength={20_000}
          rows={4}
          onChange={(e) => {
            setPrompt(e.target.value)
          }}
          className={`${FIELD} w-full resize-y field-sizing-content max-h-80 min-h-28`}
        />
        <div className="flex flex-wrap gap-3">
          <select
            aria-label={t('session.tool')}
            value={tool}
            disabled={followed !== null}
            onChange={(e) => {
              setTool(e.target.value)
            }}
            className={FIELD}
          >
            <option value="CLAUDE">Claude Code</option>
            <option value="OPENCODE">opencode</option>
          </select>
          <select
            aria-label={t('session.folder')}
            value={directory}
            disabled={followed !== null}
            onChange={(e) => {
              setDirectory(e.target.value)
            }}
            className={`${FIELD} min-w-0 max-w-full font-mono`}
          >
            <option value="">{t('session.home')}</option>
            {(Array.isArray(folders) ? folders : []).map((path) => (
              <option key={path} value={path}>
                ~/{path}
              </option>
            ))}
          </select>
          {tool === 'CLAUDE' && (
            <select
              aria-label={t('tasks.mode')}
              value={mode}
              onChange={(e) => {
                setMode(e.target.value)
              }}
              className={FIELD}
            >
              <option value="edits">{t('tasks.modeEdits')}</option>
              <option value="auto">{t('tasks.modeAuto')}</option>
            </select>
          )}
          <button
            type="submit"
            disabled={add.isPending || !prompt.trim()}
            className="ml-auto rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50 bg-[var(--color-accent)] text-[var(--color-text-inverse)]"
          >
            {t('tasks.add')}
          </button>
        </div>
        <p className="text-xs text-[var(--color-text-dim)]">
          {t(tool === 'CLAUDE' ? `tasks.${mode}Hint` : 'tasks.opencodeHint')}
        </p>
      </form>

      {isError && <LoadError onRetry={refetch} />}
      <div className="space-y-2">
        {(Array.isArray(tasks) ? tasks : []).map((task) => (
          <div key={task.id} className={CARD}>
            <div className="flex flex-wrap items-center gap-3">
              <ToolBadge tool={task.tool} />
              <button
                type="button"
                aria-expanded={shown === task.id}
                onClick={() => {
                  setShown((id) => (id === task.id ? null : task.id))
                }}
                className="min-w-40 flex-1 truncate py-1 pointer-coarse:py-3 text-left text-sm text-[var(--color-text)] cursor-pointer"
              >
                {task.prompt}
              </button>
              <span className="text-xs font-mono text-[var(--color-text-dim)]">
                ~/{task.directory}
              </span>
              <span
                className={`text-xs font-medium ${task.status === 'running' ? 'animate-pulse' : ''}`}
                style={{ color: STATUS_COLORS[task.status] }}
              >
                {t(`tasks.${task.status}`)}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (open(task) && !window.confirm(t('tasks.confirmStop'))) return
                  remove.mutate(task.id)
                }}
                className="text-xs rounded-full px-3 py-1 pointer-coarse:py-3 border border-[var(--color-border)] text-[var(--color-text-dim)] hover:border-[var(--color-red)] hover:text-[var(--color-red)]"
              >
                {t(open(task) ? 'tasks.stop' : 'common.delete')}
              </button>
            </div>
            {shown === task.id && <TaskDetails task={task} onReuse={reuse} onContinue={follow} />}
          </div>
        ))}
        {tasks?.length === 0 && (
          <Empty>
            {t('tasks.empty')}
            <span className="mt-3 flex flex-wrap justify-center gap-2">
              {EXAMPLES.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={QUIET}
                  onClick={() => {
                    setPrompt(t(key))
                    write()
                  }}
                >
                  {t(key)}
                </button>
              ))}
            </span>
          </Empty>
        )}
      </div>
    </div>
  )
}
