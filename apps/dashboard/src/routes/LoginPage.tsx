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

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FIELD } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { useAuthStore } from '../stores/auth'

import type { SyntheticEvent } from 'react'

export function LoginPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [totp, setTotp] = useState(false)
  const [oidc, setOidc] = useState(false)
  const setUser = useAuthStore((s) => s.setUser)
  const expired = useAuthStore((s) => s.expired)

  useEffect(() => {
    api
      .getAuthConfig()
      .then((config) => {
        setOidc(config.oidc)
      })
      .catch(() => {
        // local login stays available
      })
  }, [])

  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await api.login(email, password, totpCode)
      setUser(data.user)
    } catch (err: unknown) {
      const body = err instanceof ApiError ? err.body : {}
      if (body.code === 'TOTP_REQUIRED') {
        const firstPrompt = !totp
        setTotp(true)
        if (firstPrompt) return
      }
      setError(err instanceof Error ? err.message : t('auth.loginFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)]">
      <div
        className="mx-3 w-full max-w-md p-8 rounded-xl"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
      >
        <h1 className="text-2xl font-bold text-[var(--color-text)] mb-6">{t('app.title')}</h1>
        {window.location.hash.startsWith('#/invite/') && (
          <p role="status" className="mb-4 text-sm text-[var(--color-accent)]">
            {t('invite.signIn')}
          </p>
        )}
        {expired && (
          <p role="status" className="mb-4 text-sm text-[var(--color-yellow)]">
            {t('auth.expired')}
          </p>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm text-[var(--color-text-dim)] mb-1">
              {t('auth.email')}
            </label>
            <input
              id="email"
              aria-invalid={error !== ''}
              aria-describedby={error ? 'login-error' : undefined}
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
              }}
              className={FIELD}
              required
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm text-[var(--color-text-dim)] mb-1">
              {t('auth.password')}
            </label>
            <input
              id="password"
              aria-invalid={error !== ''}
              aria-describedby={error ? 'login-error' : undefined}
              type={reveal ? 'text' : 'password'}
              autoComplete="current-password"
              spellCheck={false}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
              }}
              className={FIELD}
              required
            />
            <label className="mt-2 flex items-center gap-2 text-xs text-[var(--color-text-dim)]">
              <input
                type="checkbox"
                checked={reveal}
                onChange={(e) => {
                  setReveal(e.target.checked)
                }}
              />
              {t('password.show')}
            </label>
          </div>
          {totp && (
            <div>
              <label htmlFor="totp" className="block text-sm text-[var(--color-text-dim)] mb-1">
                {t('auth.totpOrBackup')}
              </label>
              <input
                id="totp"
                autoComplete="one-time-code"
                maxLength={20}
                value={totpCode}
                onChange={(e) => {
                  setTotpCode(e.target.value)
                }}
                className="w-full px-3 py-2 rounded-lg text-sm outline-none focus:ring-2"
                style={{
                  background: 'var(--color-surface-2)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text)',
                }}
                required
              />
            </div>
          )}
          {error && (
            <p id="login-error" className="text-[var(--color-red)] text-sm" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
            style={{
              background: 'var(--color-accent)',
              color: 'var(--color-text-inverse)',
            }}
          >
            {loading ? t('auth.signingIn') : t('auth.signIn')}
          </button>
        </form>
        {oidc && (
          <a
            href="/auth/oidc/start"
            className="mt-4 block text-center text-sm text-[var(--color-accent)]"
          >
            {t('auth.signInOidc')}
          </a>
        )}
      </div>
    </div>
  )
}
