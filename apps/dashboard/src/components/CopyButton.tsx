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
import { QUIET } from './ui'

/** Copies a text and says, to eyes and screen readers alike, whether it worked. */
export function CopyButton({ text, what }: { text: string; what: string }) {
  const { t } = useTranslation()
  const [result, setResult] = useState<'copied' | 'copyFailed' | null>(null)
  useEffect(() => {
    if (!result) return
    const timer = setTimeout(() => {
      setResult(null)
    }, 2000)
    return () => {
      clearTimeout(timer)
    }
  }, [result])

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className={QUIET}
        aria-label={t('common.copyWhat', { what })}
        onClick={() => {
          // Refused without HTTPS or focus: the person is told and can select the text
          void (async () => {
            try {
              await navigator.clipboard.writeText(text)
              setResult('copied')
            } catch {
              setResult('copyFailed')
            }
          })()
        }}
      >
        {t('common.copy')}
      </button>
      <span role="status" className="text-xs text-[var(--color-text-dim)]">
        {result ? t(`common.${result}`) : ''}
      </span>
    </span>
  )
}
