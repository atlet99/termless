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
import { useEffect, useId, useRef, useState } from 'react'
import { api } from '../lib/api'
import { repositoryFolder, type Place } from '../lib/session-place'
import { useTranslation } from 'react-i18next'
import type { SyntheticEvent } from 'react'

const TOOLS = [
  { id: 'BASH', label: 'Bash' },
  { id: 'CLAUDE', label: 'Claude Code' },
  { id: 'OPENCODE', label: 'opencode' },
]

interface NewSessionDialogProps {
  onClose: () => void
  onCreate: (tool: string, name: string | undefined, place?: Place) => void
}

// Values of the folder list that are not folders: no directory name contains ":"
const CLONE = ':clone'
const CREATE = ':create'

const FIELD =
  'mt-1 w-full px-3 py-2 rounded-lg text-sm bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text)]'

function placeOf(choice: string, url: string, folder: string): Place | undefined {
  if (choice === CLONE) return { clone: url.trim(), folder }
  if (choice === CREATE) return { create: folder }
  return choice === '' ? undefined : { directory: choice }
}

/** Asks what to run, where and how to call it. Mounted only while open. */
export function NewSessionDialog({ onClose, onCreate }: NewSessionDialogProps) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [tool, setTool] = useState('BASH')
  const [name, setName] = useState('')
  const [choice, setChoice] = useState('')
  const [url, setUrl] = useState('')
  const [typed, setTyped] = useState('')
  // Without the list the home directory, a new folder and cloning still work
  const { data: folders } = useQuery<string[]>({
    queryKey: ['folders'],
    queryFn: () => api.get('/api/v1/folders'),
    staleTime: 0,
  })
  const folder = typed || (choice === CLONE ? repositoryFolder(url) : '')

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    // Escape closes a modal dialog by itself and ends in onClose
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby={`${id}-title`}
      className="m-auto w-full max-w-sm rounded-xl p-6 backdrop:bg-black/60"
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        color: 'var(--color-text)',
      }}
    >
      <form
        className="space-y-4"
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          const place = placeOf(choice, url, folder)
          onCreate(tool, name.trim() || undefined, ...(place ? [place] : []))
          onClose()
        }}
      >
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {t('session.new')}
        </h2>
        <fieldset className="space-y-2">
          <legend className="text-sm text-[var(--color-text-dim)] mb-1">{t('session.tool')}</legend>
          {TOOLS.map((option) => (
            <label key={option.id} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="tool"
                value={option.id}
                checked={tool === option.id}
                onChange={() => {
                  setTool(option.id)
                }}
              />
              {option.label}
            </label>
          ))}
        </fieldset>
        <label className="block text-sm text-[var(--color-text-dim)]" htmlFor={`${id}-name`}>
          {t('session.name')}
          <input
            id={`${id}-name`}
            value={name}
            maxLength={100}
            autoComplete="off"
            onChange={(event) => {
              setName(event.target.value)
            }}
            className="mt-1 w-full px-3 py-2 rounded-lg text-sm"
            style={{
              background: 'var(--color-surface-2)',
              border: '1px solid var(--color-border)',
              color: 'var(--color-text)',
            }}
          />
        </label>
        <label className="block text-sm text-[var(--color-text-dim)]" htmlFor={`${id}-folder`}>
          {t('session.folder')}
          <select
            id={`${id}-folder`}
            value={choice}
            onChange={(event) => {
              setChoice(event.target.value)
              setTyped('')
            }}
            className={FIELD}
          >
            <option value="">{t('session.home')}</option>
            <option value={CLONE}>{t('session.clone')}</option>
            <option value={CREATE}>{t('session.newFolder')}</option>
            {(Array.isArray(folders) ? folders : []).map((path) => (
              <option key={path} value={path}>
                ~/{path}
              </option>
            ))}
          </select>
        </label>
        {choice === CLONE && (
          <label className="block text-sm text-[var(--color-text-dim)]" htmlFor={`${id}-url`}>
            {t('workspaces.gitUrl')}
            <input
              id={`${id}-url`}
              value={url}
              required
              pattern="(https?://|git@)\S+"
              placeholder="https://github.com/owner/repository"
              autoComplete="off"
              onChange={(event) => {
                setUrl(event.target.value)
              }}
              className={`${FIELD} font-mono`}
            />
          </label>
        )}
        {(choice === CLONE || choice === CREATE) && (
          <label className="block text-sm text-[var(--color-text-dim)]" htmlFor={`${id}-into`}>
            {t('session.folderName')}
            <input
              id={`${id}-into`}
              value={folder}
              required
              pattern="[A-Za-z0-9_\-]{1,100}"
              title={t('session.folderRule')}
              autoComplete="off"
              onChange={(event) => {
                setTyped(event.target.value)
              }}
              className={`${FIELD} font-mono`}
            />
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="px-3 py-1.5 rounded-lg text-sm text-[var(--color-text-dim)]"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg text-sm font-medium"
            style={{ background: 'var(--color-accent)', color: 'var(--color-bg)' }}
          >
            {t('session.create')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
