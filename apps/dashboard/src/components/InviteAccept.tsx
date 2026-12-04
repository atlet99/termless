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
import { useQuery } from '@tanstack/react-query'
import { TerminalView } from './LazyTerminal'
import { api } from '../lib/api'
import { ToolBadge } from './ToolBadge'
import { QUIET } from './ui'

interface InviteAcceptProps {
  inviteToken: string
}

interface InviteData {
  sessionId: string
  tool: string
  inviter: string
}

function Back() {
  const { t } = useTranslation()
  return (
    <a href="#/sessions" className={QUIET}>
      {t('invite.back')}
    </a>
  )
}

export function InviteAccept({ inviteToken }: InviteAcceptProps) {
  const { t } = useTranslation()
  const {
    data: invite,
    isLoading,
    error,
  } = useQuery<InviteData>({
    queryKey: ['invite', inviteToken],
    queryFn: () => api.get(`/api/v1/invites/${inviteToken}`),
  })

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-[var(--color-bg)]">
        <p role="status" className="text-[var(--color-text-dim)]">
          {t('invite.loading')}
        </p>
      </div>
    )
  }

  if (error || !invite) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4 px-4 text-center bg-[var(--color-bg)]">
        <p role="alert" className="text-[var(--color-red)]">
          {t('invite.invalid')}
        </p>
        <Back />
      </div>
    )
  }

  return (
    <div className="h-screen flex flex-col bg-[var(--color-bg)]">
      <header className="flex flex-wrap items-center gap-3 px-4 py-2 bg-[var(--color-surface)] border-b border-[var(--color-border)]">
        <h1 className="text-sm font-medium text-[var(--color-accent)]">
          {t('invite.pairSession')}
        </h1>
        <ToolBadge tool={invite.tool} />
        <span className="flex-1 min-w-0 truncate text-sm text-[var(--color-text-dim)]">
          {t('invite.invitedBy')} {invite.inviter}
        </span>
        <Back />
      </header>
      <div className="flex-1 min-h-0">
        <TerminalView sessionId={invite.sessionId} inviteToken={inviteToken} />
      </div>
    </div>
  )
}
