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
import { AppToaster } from './components/AppToaster'
import { AuditLog } from './components/AuditLog'
import { InviteAccept } from './components/InviteAccept'
import { ShareViewer } from './components/ShareViewer'
import { ChangePasswordPage } from './routes/ChangePasswordPage'
import { DashboardPage } from './routes/DashboardPage'
import { LoginPage } from './routes/LoginPage'
import { useAuthStore } from './stores/auth'

function getRoute(): { page: string; param?: string } {
  const hash = window.location.hash.slice(1)
  if (hash.startsWith('/view/')) return { page: 'share', param: hash.slice(6) }
  if (hash.startsWith('/invite/')) return { page: 'invite', param: hash.slice(8) }
  if (hash === '/admin/audit') return { page: 'audit' }
  return { page: 'dashboard' }
}

export function App() {
  const user = useAuthStore((s) => s.user)
  const ready = useAuthStore((s) => s.ready)
  const hydrate = useAuthStore((s) => s.hydrate)
  const [route, setRoute] = useState(getRoute)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  useEffect(() => {
    const handler = () => {
      setRoute(getRoute())
    }
    window.addEventListener('hashchange', handler)
    return () => {
      window.removeEventListener('hashchange', handler)
    }
  }, [])

  if (route.page === 'share' && route.param) {
    return <ShareViewer shareToken={route.param} />
  }

  if (!ready) return null

  if (!user) {
    return <LoginPage />
  }

  if (user.mustChangePassword) {
    return <ChangePasswordPage />
  }

  if (route.page === 'invite' && route.param) {
    return <InviteAccept inviteToken={route.param} />
  }

  if (route.page === 'audit') {
    return (
      <div className="h-screen bg-[var(--color-bg)]">
        <header
          className="px-4 py-2 flex items-center gap-4"
          style={{ borderBottom: '1px solid var(--color-border)' }}
        >
          <button
            type="button"
            onClick={() => {
              window.location.hash = ''
            }}
            className="text-sm text-[var(--color-text-dim)] hover:text-[var(--color-text)]"
          >
            Back
          </button>
          <h1 className="text-lg font-bold text-[var(--color-text)]">Termless</h1>
        </header>
        <AuditLog />
      </div>
    )
  }

  return (
    <>
      <DashboardPage />
      <AppToaster />
    </>
  )
}
