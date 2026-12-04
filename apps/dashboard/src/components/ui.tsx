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

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** The few shapes every section is built from, so that they look and behave alike. */
export const CARD = 'rounded-xl p-4 bg-[var(--color-surface)] border border-[var(--color-border)]'
export const FIELD =
  'w-full min-w-0 rounded-lg px-3 py-2 text-sm bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text)] outline-none focus:border-[var(--color-accent)]'
export const PRIMARY =
  'pointer-coarse:min-h-11 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap bg-[var(--color-accent)] text-[var(--color-text-inverse)] disabled:opacity-50 cursor-pointer disabled:cursor-default'
export const QUIET =
  'inline-flex items-center justify-center pointer-coarse:min-h-11 rounded-full px-3 py-1 text-xs whitespace-nowrap border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-accent)] cursor-pointer'
/** The main action inside a list entry. */
export const CHIP =
  'inline-flex items-center justify-center pointer-coarse:min-h-11 rounded-full px-3 py-1 text-xs whitespace-nowrap bg-[var(--color-accent)] text-[var(--color-text-inverse)] cursor-pointer'
const DANGER =
  'inline-flex items-center justify-center pointer-coarse:min-h-11 rounded-full px-3 py-1 text-xs whitespace-nowrap border border-[var(--color-border)] text-[var(--color-text-dim)] hover:border-[var(--color-red)] hover:text-[var(--color-red)] cursor-pointer'

interface PageProps {
  title: string
  hint?: string
  actions?: ReactNode
  children: ReactNode
}

export function Page({ title, hint, actions, children }: PageProps) {
  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-[var(--color-text)]">{title}</h1>
          {hint !== undefined && (
            <p className="mt-1 text-sm text-[var(--color-text-dim)]">{hint}</p>
          )}
        </div>
        {actions}
      </div>
      {children}
    </div>
  )
}

/** One entry of a list: what it is on the left, what can be done with it on the right. */
export function Item({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div
      className={`${CARD} flex flex-wrap items-center gap-3 transition-colors hover:border-[var(--color-accent)]`}
    >
      <div className="flex-1 min-w-48">{children}</div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-[var(--color-border)] px-4 py-8 text-center text-sm text-[var(--color-text-dim)]">
      {children}
    </p>
  )
}

/** Placeholders in the shape of the entries to come. */
export function Loading() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t('common.loading')} className="space-y-2">
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          className="h-16 rounded-xl bg-[var(--color-surface)] motion-safe:animate-pulse"
        />
      ))}
    </div>
  )
}

/** A list that could not be fetched must not look like an empty one. */
export function LoadError({ onRetry }: { onRetry: () => unknown }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className={`${CARD} mb-2 flex flex-wrap items-center gap-3`}>
      <p className="flex-1 text-sm text-[var(--color-red)]">{t('common.loadFailed')}</p>
      <button type="button" className={QUIET} onClick={() => void onRetry()}>
        {t('common.retry')}
      </button>
    </div>
  )
}

interface DeleteButtonProps {
  /** What goes away, as the question names it. */
  name: string
  onDelete: () => void
}

/** Nothing is deleted without being asked about by name. */
export function DeleteButton({ name, onDelete }: DeleteButtonProps) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      className={DANGER}
      onClick={() => {
        if (window.confirm(t('common.confirmDelete', { name }))) onDelete()
      }}
    >
      {t('common.delete')}
    </button>
  )
}
