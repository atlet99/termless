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

import { focusTerminal, isTerminalKey, useLeaveGuard } from '../lib/terminal-keys'
import { useTheme } from '../lib/theme'
import { useDrawerFocus } from '../lib/drawer-focus'
import { useVisibleHeight } from '../lib/visible-height'
import { usePageTitle } from '../lib/page-title'
import { notifyDesktop, useAgentActivity } from '../lib/agent-activity'
import { NewSessionDialog } from '../components/NewSessionDialog'
import { sessionLabel } from '../lib/session-label'
import { preparePlace, type Place } from '../lib/session-place'
import { besideId, neighbourId } from '../lib/split'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { AdminPanel } from '../components/AdminPanel'
import { CommandPalette } from '../components/CommandPalette'
import { EnvVarsManager } from '../components/EnvVarsManager'
import { AuditLog } from '../components/AuditLog'
import { NavIcon } from '../components/NavIcon'
import { OfflineBanner } from '../components/OfflineBanner'
import { RecordingsList } from '../components/RecordingsList'
import { SessionActions } from '../components/SessionActions'
import { SessionsView } from '../components/SessionsView'
import { readLocation, useLocationSync } from '../lib/location'
import { SettingsPanel } from '../components/SettingsPanel'
import { type NavItem, Sidebar } from '../components/Sidebar'
import { SnippetManager } from '../components/SnippetManager'
import { SystemPanel } from '../components/SystemPanel'
import { TemplatesManager } from '../components/TemplatesManager'
import { loadTerminal, TerminalView } from '../components/LazyTerminal'
import { TerminalStatusBar } from '../components/TerminalStatusBar'
import { TasksPage } from '../components/TasksPage'
import { TerminalTabBar } from '../components/TerminalTabBar'
import { TopBar } from '../components/TopBar'
import { WebhooksManager } from '../components/WebhooksManager'
import { WorkspaceManager } from '../components/WorkspaceManager'
import { api } from '../lib/api'
import { noticeKey, useNotifications, type NotificationEvent } from '../lib/notifications'
import { useAuthStore } from '../stores/auth'
import type { TabColor } from '../lib/tab-order'

// The resizing library is loaded by those who split
const SplitTerminals = lazy(() => import('../components/SplitTerminals'))

/** Where the name of each section is in the translations. */
const SECTION_KEYS: Record<NavItem, string> = {
  terminal: 'terminal',
  sessions: 'sessions',
  tasks: 'tasks',
  workspaces: 'workspaces',
  recordings: 'recordings',
  templates: 'templates',
  snippets: 'snippets',
  'env-vars': 'envVars',
  webhooks: 'webhooks',
  logs: 'logs',
  admin: 'admin',
  settings: 'settings',
}

interface Session {
  id: string
  userId: string
  name: string | null
  tool: string
  color: TabColor | null
  tmuxSession: string
  workspace: string | null
  lastSeenAt: string | null
  createdAt: string
}

interface SessionTemplate {
  id: string
  name: string
  tool: string
  workingDir: string
  envVars: string | null
  createdAt: string
  updatedAt: string
}

export function DashboardPage() {
  // Fetched while the list is read, so that the first terminal does not wait
  useEffect(() => {
    void loadTerminal()
  }, [])
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  // A reload returns to what the address names
  const [opened] = useState(() => readLocation(window.location.hash))
  const [activeSessionId, setActiveSessionId] = useState<string | null>(opened.terminal)
  const [showSettings, setShowSettings] = useState(false)
  const [showPalette, setShowPalette] = useState(false)
  const [showSystem, setShowSystem] = useState(false)
  const [recordingId, setRecordingId] = useState<string | null>(null)
  const [activeNav, setActiveNav] = useState<NavItem>(opened.section)
  useLocationSync({ section: activeNav, terminal: activeSessionId }, (location) => {
    setRecordingId(null)
    setActiveSessionId(location.terminal)
    // Behind a terminal the section stays as it was: closing it returns there
    if (location.terminal === null) setActiveNav(location.section)
  })
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [isDark, toggleTheme] = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)
  const drawer = useDrawerFocus(menuOpen)
  const visibleHeight = useVisibleHeight()
  const [splitChoice, setSplitChoice] = useState<string | null>(null)
  const { events: notifications, connected } = useNotifications(user?.id ?? null)
  const lastToastedRef = useRef<NotificationEvent | undefined>(undefined)

  // News from the server. The list is a sliding window, so its length is no marker
  useEffect(() => {
    const seen = lastToastedRef.current ? notifications.indexOf(lastToastedRef.current) : -1
    for (const n of notifications.slice(seen + 1)) {
      const message = noticeKey(n)
      if (!message) continue
      if (!message.startsWith('tasks.')) {
        toast.info(t(message))
        continue
      }
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      const show = () => {
        setActiveSessionId(null)
        setActiveNav('tasks')
      }
      toast.info(t(message), { action: { label: t('tasks.show'), onClick: show } })
      if (document.hidden) notifyDesktop(t(message), n.type, show)
    }
    lastToastedRef.current = notifications.at(-1)
  }, [notifications, queryClient, t])

  const connectionStatus: 'connected' | 'degraded' | 'reconnecting' | 'offline' = connected
    ? 'connected'
    : 'reconnecting'

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Inside a terminal every key belongs to the program; Shift makes the palette's own combination
      if (isTerminalKey(e) && !(e.shiftKey && e.key.toLowerCase() === 'k')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setShowPalette((v) => !v)
      }
      if (e.key === 'Escape') {
        setShowPalette(false)
        setShowSettings(false)
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handler)
    return () => {
      window.removeEventListener('keydown', handler)
    }
  }, [])

  const { data: sessions } = useQuery<Session[]>({
    queryKey: ['sessions'],
    queryFn: () => api.getSessions(),
  })

  const { data: preferences } = useQuery({
    queryKey: ['preferences'],
    queryFn: () => api.getPreferences(),
  })

  const { data: snippets } = useQuery({
    queryKey: ['snippets'],
    queryFn: () => api.getSnippets(),
  })

  const { data: templates } = useQuery<SessionTemplate[]>({
    queryKey: ['templates'],
    queryFn: () => api.get('/api/v1/templates'),
  })

  const createSession = useMutation({
    mutationFn: async ({
      place,
      ...body
    }: {
      tool: string
      templateId?: string
      name?: string
      place?: Place | undefined
    }) => {
      // A new container or a clone takes a while, and the dialog is already gone
      const cloning = place !== undefined && 'clone' in place
      const waiting = toast.loading(t(cloning ? 'session.cloning' : 'session.starting'))
      try {
        const where = await preparePlace(place)
        return await api.post<{ id: string }>('/api/v1/sessions', { ...body, ...where })
      } finally {
        toast.dismiss(waiting)
      }
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['sessions'] })
      setActiveSessionId(created.id)
      toast.success(t('toast.sessionCreated'))
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const deleteSession = useMutation({
    mutationFn: (id: string) => api.deleteSession(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sessions'] })
      toast.success(t('toast.sessionDeleted'))
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const agents = useAgentActivity((sessions?.length ?? 0) > 0, ({ id, state }) => {
    const session = sessions?.find((s) => s.id === id)
    // The terminal in front of the user needs no announcement
    if (!session || (id === activeSessionId && !document.hidden)) return
    const message = t(`agent.${state}Alert`, { name: sessionLabel(session) })
    const show = () => {
      setRecordingId(null)
      setActiveSessionId(id)
    }
    toast.info(message, { action: { label: t('dashboard.connect'), onClick: show } })
    notifyDesktop(message, id, show)
  })

  const [asking, setAsking] = useState(false)
  // Ctrl+W and friends belong to the browser: leaving an open terminal asks first
  useLeaveGuard(activeSessionId !== null)

  // Closed elsewhere (another tab, idle expiry): do not keep showing a terminal that is gone
  const [missing, setMissing] = useState<string | null>(null)
  useEffect(() => {
    if (!activeSessionId || !sessions) return
    if (sessions.some((s) => s.id === activeSessionId)) {
      setMissing(null)
    } else if (missing === activeSessionId) {
      setActiveSessionId(null)
      setActiveNav('sessions')
    } else {
      // a just created session is not in the list yet: look once more
      setMissing(activeSessionId)
      void queryClient.invalidateQueries({ queryKey: ['sessions'] })
    }
  }, [sessions, activeSessionId, missing, queryClient])

  const renameSession = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      api.patch(`/api/v1/sessions/${id}`, { name }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const colorSession = useMutation({
    mutationFn: ({ id, color }: { id: string; color: TabColor | null }) =>
      api.patch(`/api/v1/sessions/${id}`, { color }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const arrangeSessions = useMutation({
    mutationFn: (ids: string[]) => api.put('/api/v1/sessions/order', { ids }),
    // The tabs move at once; the server's answer settles the order either way
    onMutate: (ids) => {
      queryClient.setQueryData<Session[]>(['sessions'], (list) =>
        list?.toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)),
      )
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  })

  const duplicateSession = (id: string) => {
    const source = sessions?.find((s) => s.id === id)
    if (!source) return
    createSession.mutate({
      tool: source.tool,
      ...(source.name && { name: source.name }),
      ...(source.workspace && { place: { directory: source.workspace } }),
    })
  }

  /** Ends terminals; if the shown one goes, its nearest neighbour or the session list follows. */
  const closeTerminals = (ids: string[]) => {
    const open = sessions ?? []
    const closing = open.filter((s) => ids.includes(s.id))
    const [first] = closing
    if (!first) return
    const question =
      closing.length === 1
        ? t('session.confirmClose', { name: sessionLabel(first) })
        : t('tabs.confirmCloseMany', { total: closing.length })
    if (!window.confirm(question)) return
    for (const session of closing) deleteSession.mutate(session.id)
    if (!activeSessionId || !ids.includes(activeSessionId)) return
    const index = open.findIndex((s) => s.id === activeSessionId)
    const stays = (s: Session) => !ids.includes(s.id)
    const next = open.slice(index).find(stays) ?? open.slice(0, index).findLast(stays)
    setRecordingId(null)
    setActiveSessionId(next?.id ?? null)
    if (!next) setActiveNav('sessions')
  }

  const shownSession = sessions?.find((s) => s.id === activeSessionId)
  usePageTitle(
    shownSession ? sessionLabel(shownSession) : t(`sidebar.${SECTION_KEYS[activeNav]}`),
    [...agents.values()].filter((state) => state === 'waiting').length,
  )

  const newSessionDialog = asking && (
    <NewSessionDialog
      onClose={() => {
        setAsking(false)
      }}
      onCreate={(tool, name, place) => {
        createSession.mutate({ tool, place, ...(name !== undefined && { name }) })
      }}
    />
  )

  const setFontSize = useMutation({
    mutationFn: (terminalSize: number) => api.updatePreferences({ terminalSize }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['preferences'] }),
  })

  const handleNewSession = (tool: string, templateId?: string) => {
    // 'ASK': the caller has no particular tool in mind
    if (tool === 'ASK') {
      setAsking(true)
      return
    }
    createSession.mutate({ tool, ...(templateId !== undefined && { templateId }) })
  }

  const lastTerminal = useRef<string | null>(null)
  if (activeSessionId) lastTerminal.current = activeSessionId

  const openTerminal = (id: string) => {
    setRecordingId(null)
    setActiveSessionId(id)
  }

  /** Sections replace the terminal; settings and "Terminal" are places of their own. */
  const navigate = (item: NavItem) => {
    setShowPalette(false)
    setMenuOpen(false)
    if (item === 'settings') {
      setShowSettings(true)
      return
    }
    if (item === 'terminal') {
      const open = sessions ?? []
      const target = open.find((s) => s.id === lastTerminal.current) ?? open[0]
      if (target) openTerminal(target.id)
      else setAsking(true)
      return
    }
    setRecordingId(null)
    setActiveSessionId(null)
    setActiveNav(item)
  }

  const palette = showPalette && (
    <CommandPalette
      snippets={snippets ?? []}
      isAdmin={user?.role === 'ADMIN'}
      onNavigate={navigate}
      onNewSession={(tool) => {
        setShowPalette(false)
        handleNewSession(tool)
      }}
      onSelectSnippet={(command) => {
        setShowPalette(false)
        // Without a terminal in sight the command goes to the one used last
        const target = activeSessionId ?? lastTerminal.current
        if (!target) {
          toast.error(t('palette.noTerminal'))
          return
        }
        api.post(`/api/v1/sessions/${target}/exec`, { command }).then(
          () => {
            openTerminal(target)
          },
          (error: unknown) => toast.error(error instanceof Error ? error.message : String(error)),
        )
      }}
      onClose={() => {
        setShowPalette(false)
        focusTerminal()
      }}
    />
  )

  const settings = showSettings && preferences && (
    <SettingsPanel
      preferences={preferences}
      onClose={() => {
        setShowSettings(false)
        focusTerminal()
      }}
    />
  )

  const openIds = (sessions ?? []).map((s) => s.id)
  const beside = besideId(splitChoice, activeSessionId, openIds)

  /** Choosing the terminal on the second side swaps the two: neither is shown twice. */
  const selectTab = (id: string) => {
    if (id === beside) setSplitChoice(activeSessionId)
    openTerminal(id)
  }

  const toggleSplit = () => {
    if (beside || !activeSessionId) {
      setSplitChoice(null)
      return
    }
    const other = neighbourId(activeSessionId, openIds)
    if (other) {
      setSplitChoice(other)
      return
    }
    // The only terminal: a new shell joins it
    api.post<{ id: string }>('/api/v1/sessions', { tool: 'BASH' }).then(
      async (created) => {
        await queryClient.invalidateQueries({ queryKey: ['sessions'] })
        setSplitChoice(created.id)
      },
      (error: unknown) => toast.error(error instanceof Error ? error.message : String(error)),
    )
  }

  const terminal = (sessionId: string) => (
    <TerminalView
      key={sessionId}
      record={recordingId === sessionId}
      sessionId={sessionId}
      theme={preferences?.terminalTheme ?? 'tokyo-night'}
      fontFamily={preferences?.terminalFont ?? 'JetBrains Mono'}
      fontSize={preferences?.terminalSize ?? 15}
      cursorStyle={preferences?.cursorStyle ?? 'block'}
    />
  )

  // A chosen terminal takes the whole screen
  if (activeSessionId) {
    const activeSession = sessions?.find((s) => s.id === activeSessionId)
    const terminalTabs = (sessions ?? []).map((s) => ({
      id: s.id,
      name: sessionLabel(s),
      tool: s.tool,
      color: s.color,
      agent: agents.get(s.id),
    }))

    return (
      <div
        className="relative h-dvh flex flex-col bg-[var(--color-bg)]"
        style={{ height: visibleHeight }}
      >
        <TerminalTabBar
          onBack={() => {
            setRecordingId(null)
            setActiveSessionId(null)
            setActiveNav('sessions')
          }}
          actions={
            <>
              <SessionActions
                sessionId={activeSessionId}
                recording={recordingId === activeSessionId}
                onToggleRecording={() => {
                  setRecordingId((id) => (id === activeSessionId ? null : activeSessionId))
                }}
              />
              <button
                type="button"
                title={t('split.toggle')}
                aria-label={t('split.toggle')}
                aria-pressed={beside !== null}
                onClick={toggleSplit}
                className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 flex items-center justify-center rounded text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)] aria-pressed:text-[var(--color-accent)] transition-colors"
              >
                <NavIcon icon="split" size={15} />
              </button>
              <button
                type="button"
                title={t('dashboard.settings')}
                aria-label={t('dashboard.settings')}
                onClick={() => {
                  setShowSettings(true)
                }}
                className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 flex items-center justify-center rounded text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)] transition-colors"
              >
                <NavIcon icon="settings" size={15} />
              </button>
            </>
          }
          tabs={terminalTabs}
          activeId={activeSessionId}
          onSelect={selectTab}
          onClose={(id) => {
            closeTerminals([id])
          }}
          onCloseMany={closeTerminals}
          onAdd={() => {
            handleNewSession('ASK')
          }}
          onRename={(id, name) => {
            renameSession.mutate({ id, name })
          }}
          onColor={(id, color) => {
            colorSession.mutate({ id, color })
          }}
          onDuplicate={duplicateSession}
          onReorder={(ids) => {
            arrangeSessions.mutate(ids)
          }}
        />
        {newSessionDialog}
        <div className="flex-1 min-h-0">
          {beside ? (
            <Suspense fallback={null}>
              <SplitTerminals
                first={terminal(activeSessionId)}
                second={terminal(beside)}
                secondId={beside}
                choices={terminalTabs.filter((tab) => tab.id !== activeSessionId)}
                onPick={setSplitChoice}
                onClose={() => {
                  setSplitChoice(null)
                }}
              />
            </Suspense>
          ) : (
            terminal(activeSessionId)
          )}
        </div>
        <TerminalStatusBar
          fontSize={preferences?.terminalSize ?? 15}
          onFontSize={(size) => {
            setFontSize.mutate(size)
          }}
          onToggleSystem={() => {
            setShowSystem((v) => !v)
          }}
          tool={activeSession?.tool}
          onKill={() => {
            closeTerminals([activeSessionId])
          }}
        />
        {showSystem && <SystemPanel />}
        {settings}
        {palette}
      </div>
    )
  }

  // Main dashboard layout — sidebar + topbar + content
  return (
    <div className="h-dvh flex flex-col bg-[var(--color-bg)]">
      {/* First in the tab order, seen only when it has the keyboard. The address names the section,
          so it moves the focus instead of following a link */}
      <button
        type="button"
        onClick={() => {
          document.getElementById('content')?.focus()
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:px-4 focus:py-2 focus:bg-[var(--color-accent)] focus:text-[var(--color-text-inverse)]"
      >
        {t('common.skip')}
      </button>
      <TopBar
        onLogout={() => {
          void logout()
        }}
        connectionStatus={connectionStatus}
        onOpenPalette={() => {
          setShowPalette(true)
        }}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onOpenMenu={() => {
          setMenuOpen((open) => !open)
        }}
        userEmail={user?.email}
      />

      <OfflineBanner status={connectionStatus} />

      <div className="flex flex-1 overflow-hidden">
        {menuOpen && (
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => {
              setMenuOpen(false)
            }}
            className="fixed inset-x-0 bottom-0 top-16 z-30 md:hidden"
            style={{ background: 'var(--color-overlay)' }}
          />
        )}
        {/* On narrow screens the navigation is a drawer over the page */}
        <div
          className={`${menuOpen ? 'flex fixed left-0 bottom-0 top-16 z-40' : 'hidden'} md:static md:flex`}
          ref={drawer}
        >
          <Sidebar
            active={activeNav}
            onNav={navigate}
            collapsed={sidebarCollapsed}
            onToggle={() => {
              setSidebarCollapsed((c) => !c)
            }}
            onNewSession={(tool) => {
              setMenuOpen(false)
              handleNewSession(tool)
            }}
            isAdmin={user?.role === 'ADMIN'}
          />
        </div>
        {newSessionDialog}

        {/* What lies behind the open drawer takes neither focus nor clicks */}
        <main
          id="content"
          tabIndex={-1}
          inert={menuOpen}
          className="flex-1 overflow-y-auto outline-none"
        >
          {/* Page content */}
          <div className="p-3 md:p-6">
            {activeNav === 'sessions' && (
              <SessionsView
                sessions={sessions ?? []}
                agents={agents}
                templates={templates}
                onCreateSession={(tool, templateId) => {
                  createSession.mutate({
                    tool,
                    ...(templateId !== undefined && { templateId }),
                  })
                }}
                onConnect={openTerminal}
                onDelete={(id) => {
                  closeTerminals([id])
                }}
                onRename={(id, name) => {
                  renameSession.mutate({ id, name })
                }}
                isPending={createSession.isPending}
              />
            )}

            {activeNav === 'tasks' && <TasksPage />}
            {activeNav === 'workspaces' && (
              <WorkspaceManager
                onOpen={(workspaceId, name) => {
                  createSession.mutate({ tool: 'BASH', name, place: { workspaceId } })
                }}
              />
            )}
            {activeNav === 'recordings' && <RecordingsList />}
            {activeNav === 'webhooks' && <WebhooksManager />}
            {activeNav === 'env-vars' && <EnvVarsManager />}
            {activeNav === 'snippets' && <SnippetManager />}
            {activeNav === 'templates' && <TemplatesManager />}
            {activeNav === 'logs' && user?.role === 'ADMIN' && <AuditLog />}
            {activeNav === 'admin' && user?.role === 'ADMIN' && <AdminPanel />}
          </div>
        </main>
      </div>

      {settings}
      {palette}
    </div>
  )
}
