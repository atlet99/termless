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

import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, ApiError } from '../lib/api'
import { useAuthStore } from '../stores/auth'

import type { SyntheticEvent } from 'react'

export function LoginPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [totp, setTotp] = useState<{ secret?: string; uri?: string } | null>(null)
  const [oidc, setOidc] = useState(false)
  const [qr, setQr] = useState('')
  const setUser = useAuthStore((s) => s.setUser)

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

  useEffect(() => {
    if (!totp?.uri) return
    QRCode.toDataURL(totp.uri, { margin: 1, width: 192 })
      .then(setQr)
      .catch(() => {
        // the key below the code can still be typed in
      })
  }, [totp?.uri])

  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await api.login(email, password, totpCode)
      setUser(data.user)
    } catch (err: unknown) {
      const body = err instanceof ApiError ? err.body : {}
      if (body.code === 'TOTP_SETUP_REQUIRED' || body.code === 'TOTP_REQUIRED') {
        const firstPrompt = !totp
        setTotp({ ...totp, ...body })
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
        className="w-full max-w-md p-8 rounded-xl"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
      >
        <h1 className="text-2xl font-bold text-[var(--color-text)] mb-6">{t('app.title')}</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm text-[var(--color-text-dim)] mb-1">
              {t('auth.email')}
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
              }}
              className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-colors"
              style={{
                background: 'var(--color-surface-2)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text)',
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = 'var(--color-accent)'
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = 'var(--color-border)'
              }}
              required
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm text-[var(--color-text-dim)] mb-1">
              {t('auth.password')}
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
              }}
              className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-colors"
              style={{
                background: 'var(--color-surface-2)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text)',
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = 'var(--color-accent)'
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = 'var(--color-border)'
              }}
              required
            />
          </div>
          {totp && (
            <div>
              {totp.secret && qr && (
                <img
                  src={qr}
                  alt="QR code of the authenticator key"
                  className="mx-auto mb-2 rounded"
                />
              )}
              {totp.secret && (
                <p className="mb-2 text-sm text-[var(--color-text-dim)]">
                  {t('auth.totpSetup')}{' '}
                  <a href={totp.uri} className="break-all font-mono text-[var(--color-accent)]">
                    {totp.secret}
                  </a>
                </p>
              )}
              <label htmlFor="totp" className="block text-sm text-[var(--color-text-dim)] mb-1">
                {t('auth.totpCode')}
              </label>
              <input
                id="totp"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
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
            <p className="text-[var(--color-red)] text-sm" role="alert" aria-live="polite">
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
