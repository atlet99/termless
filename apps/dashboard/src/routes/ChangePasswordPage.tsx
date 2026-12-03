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

import { useTranslation } from 'react-i18next'
import { ChangePasswordForm } from '../components/ChangePasswordForm'
import { useAuthStore } from '../stores/auth'

/** Shown instead of the dashboard while the account still has a password someone else gave it. */
export function ChangePasswordPage() {
  const { t } = useTranslation()
  const logout = useAuthStore((s) => s.logout)
  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] p-4">
      <div
        className="w-full max-w-sm rounded-xl p-8"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
      >
        <h1 className="text-xl font-semibold mb-2 text-[var(--color-text)]">
          {t('password.title')}
        </h1>
        <p className="text-sm mb-6 text-[var(--color-text-dim)]">{t('password.required')}</p>
        <ChangePasswordForm />
        <button
          type="button"
          onClick={() => {
            void logout()
          }}
          className="mt-4 w-full text-sm text-[var(--color-text-dim)] hover:text-[var(--color-text)]"
        >
          {t('password.logout')}
        </button>
      </div>
    </main>
  )
}
