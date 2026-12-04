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
import type { AgentState } from '../lib/agent-activity'
import { elapsed } from '../lib/elapsed'
import { sessionLabel } from '../lib/session-label'
import { AgentBadge } from './AgentBadge'
import { EnvironmentUpdate } from './EnvironmentUpdate'
import { TabNameInput } from './TabNameInput'
import { ToolBadge } from './ToolBadge'
import { CHIP, Empty, Item, Page, PRIMARY, QUIET } from './ui'

interface Session {
  id: string
  name: string | null
  tool: string
  workspace: string | null
  lastSeenAt: string | null
  createdAt: string
}

interface SessionsViewProps {
  sessions: Session[]
  agents: Map<string, AgentState>
  templates: { id: string; name: string; tool: string }[] | undefined
  onCreateSession: (tool: string, templateId?: string) => void
  onConnect: (id: string) => void
  onDelete: (id: string) => void
  onRename: (id: string, name: string) => void
  isPending: boolean
}

const TOOLS = [
  { id: 'BASH', label: 'session.newBash' },
  { id: 'CLAUDE', label: 'session.newClaude' },
  { id: 'OPENCODE', label: 'session.newOpencode' },
]

export function SessionsView({
  sessions,
  agents,
  templates,
  onCreateSession,
  onConnect,
  onDelete,
  onRename,
  isPending,
}: SessionsViewProps) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<string | null>(null)

  return (
    <Page
      title={t('dashboard.activeSessions')}
      actions={
        <div className="flex flex-wrap gap-2">
          {TOOLS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              disabled={isPending}
              onClick={() => {
                onCreateSession(tool.id)
              }}
              className={PRIMARY}
            >
              {t(tool.label)}
            </button>
          ))}
        </div>
      }
    >
      <EnvironmentUpdate />

      {templates && templates.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[var(--color-text-dim)]">
            {t('dashboard.fromTemplate')}
          </span>
          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => {
                onCreateSession(template.tool, template.id)
              }}
              className={QUIET}
            >
              {template.name} · {template.tool.toLowerCase()}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <ul className="space-y-2">
          {sessions.map((session) => {
            const agent = agents.get(session.id)
            return (
              <Item
                key={session.id}
                actions={
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onConnect(session.id)
                      }}
                      className={CHIP}
                    >
                      {t('dashboard.connect')}
                    </button>
                    <button
                      type="button"
                      className={QUIET}
                      onClick={() => {
                        setEditing(session.id)
                      }}
                    >
                      {t('session.rename')}
                    </button>
                    <button
                      type="button"
                      className={`${QUIET} hover:border-[var(--color-red)] hover:text-[var(--color-red)]`}
                      onClick={() => {
                        onDelete(session.id)
                      }}
                    >
                      {t('dashboard.delete')}
                    </button>
                  </>
                }
              >
                <div className="flex flex-wrap items-center gap-3">
                  <ToolBadge tool={session.tool} />
                  {editing === session.id ? (
                    <TabNameInput
                      initial={sessionLabel(session)}
                      label={t('session.renamePrompt')}
                      onDone={(name) => {
                        setEditing(null)
                        if (name !== undefined) onRename(session.id, name)
                      }}
                    />
                  ) : (
                    <span className="text-sm text-[var(--color-text)]">
                      {sessionLabel(session)}
                    </span>
                  )}
                  {agent && (
                    <span className="flex items-center gap-1.5 text-xs text-[var(--color-text-dim)]">
                      <AgentBadge state={agent} />
                      {t(`agent.${agent}`)}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap gap-4 text-xs text-[var(--color-text-dim)]">
                  <span className="font-mono">~/{session.workspace ?? ''}</span>
                  <span>{t('session.age', { time: elapsed(session.createdAt) })}</span>
                  {session.lastSeenAt !== null && (
                    <span>{t('session.seen', { time: elapsed(session.lastSeenAt) })}</span>
                  )}
                </div>
              </Item>
            )
          })}
        </ul>
        {sessions.length === 0 && (
          <Empty>
            {t('dashboard.noSessions')}
            <br />
            {t('dashboard.firstSteps')}
          </Empty>
        )}
      </div>
    </Page>
  )
}
