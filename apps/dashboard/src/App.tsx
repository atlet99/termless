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

import { lazy, Suspense, useEffect, useState } from 'react'
import { AppToaster } from './components/AppToaster'
import { ChangePasswordPage } from './routes/ChangePasswordPage'
import { LoginPage } from './routes/LoginPage'
import { useAuthStore } from './stores/auth'

const InviteAccept = lazy(async () => ({
  default: (await import('./components/InviteAccept')).InviteAccept,
}))

const ShareViewer = lazy(async () => ({
  default: (await import('./components/ShareViewer')).ShareViewer,
}))

const DashboardPage = lazy(async () => ({
  default: (await import('./routes/DashboardPage')).DashboardPage,
}))

function getRoute(): { page: string; param?: string } {
  const hash = window.location.hash.slice(1)
  if (hash.startsWith('/view/')) return { page: 'share', param: hash.slice(6) }
  if (hash.startsWith('/invite/')) return { page: 'invite', param: hash.slice(8) }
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
    return (
      <Suspense fallback={null}>
        <ShareViewer shareToken={route.param} />
      </Suspense>
    )
  }

  if (!ready) return null

  if (!user) {
    return <LoginPage />
  }

  if (user.mustChangePassword) {
    return <ChangePasswordPage />
  }

  if (route.page === 'invite' && route.param) {
    return (
      <Suspense fallback={null}>
        <InviteAccept inviteToken={route.param} />
      </Suspense>
    )
  }

  return (
    <>
      <Suspense fallback={null}>
        <DashboardPage />
      </Suspense>
      <AppToaster />
    </>
  )
}
