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

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { api } from '../lib/api'

interface ShareDialogProps {
  sessionId: string
  onClose: () => void
}

const BUTTON =
  'px-3 py-1.5 text-xs border border-[var(--color-border)] rounded-full text-[var(--color-text)] hover:border-[var(--color-accent)] transition-colors cursor-pointer'

export function ShareDialog({ sessionId, onClose }: ShareDialogProps) {
  const { t } = useTranslation()
  const [expiresIn, setExpiresIn] = useState('1h')
  const [link, setLink] = useState('')

  const report = (error: Error) => {
    toast.error(error.message)
  }

  const create = (kind: 'share' | 'invite') => {
    api
      .post<{ url: string }>(`/api/v1/sessions/${sessionId}/${kind}`, { expiresIn })
      .then(async ({ url }) => {
        const full = `${window.location.origin}${url}`
        setLink(full)
        try {
          await navigator.clipboard.writeText(full)
          toast.success(t('share.copied'))
        } catch {
          // The clipboard needs HTTPS or localhost; the link stays selectable
        }
      })
      .catch(report)
  }

  const revoke = () => {
    api
      .delete(`/api/v1/sessions/${sessionId}/share`)
      .then(() => {
        setLink('')
        toast.success(t('share.revoked'))
      })
      .catch(report)
  }

  return (
    <div
      role="dialog"
      aria-label={t('share.title')}
      className="absolute right-2 top-14 z-20 w-96 p-4 rounded-xl flex flex-col gap-3"
      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-[var(--color-text)]">{t('share.title')}</h2>
        <button type="button" onClick={onClose} className={BUTTON}>
          {t('common.close')}
        </button>
      </div>
      <label className="flex items-center gap-2 text-xs text-[var(--color-text-dim)]">
        {t('share.expiresIn')}
        <select
          value={expiresIn}
          onChange={(event) => {
            setExpiresIn(event.target.value)
          }}
          className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded px-2 py-1 text-[var(--color-text)]"
        >
          {['1h', '24h', '7d'].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          className={BUTTON}
          onClick={() => {
            create('share')
          }}
        >
          {t('share.viewLink')}
        </button>
        <button
          type="button"
          className={BUTTON}
          onClick={() => {
            create('invite')
          }}
        >
          {t('share.inviteLink')}
        </button>
      </div>
      {link && (
        <input
          readOnly
          value={link}
          aria-label={t('share.title')}
          onFocus={(event) => {
            event.target.select()
          }}
          className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded px-2 py-1 text-xs font-mono text-[var(--color-text)]"
        />
      )}
      <button type="button" className={`${BUTTON} self-start`} onClick={revoke}>
        {t('share.revoke')}
      </button>
    </div>
  )
}
