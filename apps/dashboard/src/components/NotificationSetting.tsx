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
import { canNotify } from '../lib/agent-activity'

export function NotificationSetting() {
  const { t } = useTranslation()
  const [permission, setPermission] = useState(() => (canNotify() ? Notification.permission : null))
  if (permission === null) return null
  return (
    <div>
      <p className="mb-2 text-sm text-[var(--color-text-dim)]">{t('agent.notifyHint')}</p>
      {permission === 'default' ? (
        <button
          type="button"
          onClick={() => {
            void Notification.requestPermission().then(setPermission)
          }}
          className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-text)] hover:border-[var(--color-accent)]"
        >
          {t('agent.notifyAllow')}
        </button>
      ) : (
        <p className="text-sm text-[var(--color-text)]">
          {t(permission === 'granted' ? 'agent.notifyOn' : 'agent.notifyBlocked')}
        </p>
      )}
    </div>
  )
}
