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

import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/auth'
import type { SyntheticEvent } from 'react'

const MIN_LENGTH = 12

const inputStyle = {
  background: 'var(--color-surface-2)',
  border: '1px solid var(--color-border)',
  color: 'var(--color-text)',
}

export function ChangePasswordForm({ onChanged }: { onChanged?: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [visible, setVisible] = useState(false)
  // Errors appear once the user has left the field or tried to submit, never while typing
  const [invalid, setInvalid] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault()
    if (newPassword.length < MIN_LENGTH) {
      setInvalid(true)
      return
    }
    setError('')
    setBusy(true)
    try {
      const { user: updated } = await api.changePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setUser(updated)
      onChanged?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('password.failed'))
    } finally {
      setBusy(false)
    }
  }

  const field = (name: string) => `${id}-${name}`
  const check = (input: HTMLInputElement) => {
    // validity.tooShort stays false for restored and scripted values: count here as well
    setInvalid(input.value.length < MIN_LENGTH)
  }

  return (
    <form
      onSubmit={(event) => {
        void submit(event)
      }}
      className="space-y-4"
    >
      {/* Tells password managers which account the new password belongs to */}
      <input
        type="text"
        name="username"
        autoComplete="username"
        value={user?.email ?? ''}
        readOnly
        hidden
      />
      <div>
        <label
          htmlFor={field('current')}
          className="block text-sm mb-1 text-[var(--color-text-dim)]"
        >
          {t('password.current')}
        </label>
        <input
          id={field('current')}
          name="current-password"
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(event) => {
            setCurrentPassword(event.target.value)
          }}
          className="w-full px-3 py-2 rounded-lg text-sm"
          style={inputStyle}
        />
      </div>
      <div>
        <label htmlFor={field('new')} className="block text-sm mb-1 text-[var(--color-text-dim)]">
          {t('password.new')}
        </label>
        <span id={field('hint')} className="block text-xs mb-1 text-[var(--color-text-dim)]">
          {t('password.hint', { count: MIN_LENGTH })}
        </span>
        <input
          id={field('new')}
          name="new-password"
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          required
          minLength={MIN_LENGTH}
          maxLength={128}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${field('hint')} ${field('error')}` : field('hint')}
          value={newPassword}
          onChange={(event) => {
            setNewPassword(event.target.value)
            if (invalid) check(event.target)
          }}
          onBlur={(event) => {
            if (event.target.value) check(event.target)
          }}
          onInvalid={() => {
            setInvalid(true)
          }}
          className="w-full px-3 py-2 rounded-lg text-sm"
          style={{ ...inputStyle, ...(invalid && { borderColor: 'var(--color-red)' }) }}
        />
        {invalid && (
          <p id={field('error')} className="mt-1 text-xs text-[var(--color-red)]">
            {t('password.tooShort', { count: MIN_LENGTH })}
          </p>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm text-[var(--color-text-dim)]">
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => {
            setVisible(event.target.checked)
          }}
        />
        {t('password.show')}
      </label>
      {error && (
        <p role="alert" className="text-sm text-[var(--color-red)]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="w-full py-2 rounded-lg text-sm font-medium disabled:opacity-50"
        style={{ background: 'var(--color-accent)', color: 'var(--color-bg)' }}
      >
        {t('password.submit')}
      </button>
    </form>
  )
}
