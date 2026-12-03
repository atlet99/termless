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
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import type { SyntheticEvent } from 'react'

const fieldClass = 'w-full px-3 py-2 rounded-lg text-sm'
const fieldStyle = {
  background: 'var(--color-surface-2)',
  border: '1px solid var(--color-border)',
  color: 'var(--color-text)',
}
const buttonStyle = { background: 'var(--color-accent)', color: 'var(--color-bg)' }

interface Status {
  enabled: boolean
  backupCodesLeft: number
}

export function TwoFactorSettings() {
  const { t } = useTranslation()
  const id = useId()
  const queryClient = useQueryClient()
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [pending, setPending] = useState<{ secret: string; qr: string; codes: string[] } | null>(
    null,
  )
  const [backupCodes, setBackupCodes] = useState<string[]>([])

  const { data: status } = useQuery({
    queryKey: ['totp'],
    queryFn: () => api.get<Status>('/auth/totp'),
  })

  const step = useMutation({
    mutationFn: async () => {
      if (status?.enabled) {
        await api.post('/auth/totp/disable', { currentPassword: password })
        setBackupCodes([])
      } else if (pending) {
        await api.post('/auth/totp/verify', { totpCode: code })
        setBackupCodes(pending.codes)
        setPending(null)
      } else {
        const result = await api.post<{ secret: string; uri: string; backupCodes: string[] }>(
          '/auth/totp/setup',
          { currentPassword: password },
        )
        setPending({
          secret: result.secret,
          codes: result.backupCodes,
          // Loaded here: only enrolment draws a code
          qr: await (await import('qrcode')).default.toDataURL(result.uri, {
            margin: 1,
            width: 192,
          }),
        })
        return
      }
      setPassword('')
      setCode('')
      await queryClient.invalidateQueries({ queryKey: ['totp'] })
    },
  })

  if (!status) return null
  const needsPassword = status.enabled || !pending
  const needsCode = !status.enabled && pending !== null
  let action = t('twoFactor.setUp')
  if (pending) action = t('twoFactor.enable')
  if (status.enabled) action = t('twoFactor.disable')

  return (
    <form
      className="space-y-3 text-sm text-[var(--color-text-dim)]"
      onSubmit={(event: SyntheticEvent) => {
        event.preventDefault()
        step.mutate()
      }}
    >
      <p>
        {status.enabled ? t('twoFactor.on', { count: status.backupCodesLeft }) : t('twoFactor.off')}
      </p>
      {backupCodes.length > 0 && (
        <div role="status">
          <p className="mb-1 text-[var(--color-text)]">{t('twoFactor.saveCodes')}</p>
          <ul aria-label={t('twoFactor.codes')} className="grid grid-cols-2 gap-1 font-mono">
            {backupCodes.map((backupCode) => (
              <li key={backupCode}>{backupCode}</li>
            ))}
          </ul>
        </div>
      )}
      {pending && (
        <div>
          <img src={pending.qr} alt={t('twoFactor.qr')} className="mx-auto mb-2 rounded" />
          <p className="break-all">
            {t('twoFactor.key')} <code>{pending.secret}</code>
          </p>
        </div>
      )}
      {needsPassword && (
        <label className="block" htmlFor={`${id}-password`}>
          {t('password.current')}
          <input
            id={`${id}-password`}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
            }}
            className={fieldClass}
            style={fieldStyle}
          />
        </label>
      )}
      {needsCode && (
        <label className="block" htmlFor={`${id}-code`}>
          {t('auth.totpCode')}
          <input
            id={`${id}-code`}
            autoComplete="one-time-code"
            required
            minLength={6}
            maxLength={20}
            value={code}
            onChange={(event) => {
              setCode(event.target.value.trim())
            }}
            className={fieldClass}
            style={fieldStyle}
          />
        </label>
      )}
      {step.error && (
        <p role="alert" className="text-[var(--color-red)]">
          {step.error.message}
        </p>
      )}
      <button
        type="submit"
        disabled={step.isPending}
        className="w-full py-2 rounded-lg font-medium disabled:opacity-50"
        style={buttonStyle}
      >
        {action}
      </button>
    </form>
  )
}
