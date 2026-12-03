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

import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { api } from './api'

export type AgentState = 'working' | 'waiting' | 'done'

export interface Activity {
  id: string
  state: AgentState
  since: number
}

export const AGENT_COLORS: Record<AgentState, string> = {
  working: 'var(--color-accent)',
  waiting: 'var(--color-yellow)',
  done: 'var(--color-green)',
}

/** The terminals that began to wait or finished between two answers. */
export function newAlerts(previous: Activity[] | undefined, next: Activity[]): Activity[] {
  // The first answer describes the past: nothing in it is news
  if (!previous) return []
  return next.filter(
    (now) =>
      now.state !== 'working' &&
      !previous.some(
        (was) => was.id === now.id && was.since === now.since && was.state === now.state,
      ),
  )
}

/** Asks what the agents do, also while the page is in the background, and reports the news. */
export function useAgentActivity(enabled: boolean, onAlert: (alert: Activity) => void) {
  const { data } = useQuery<Activity[]>({
    queryKey: ['activity'],
    queryFn: () => api.get('/api/v1/sessions/activity'),
    enabled,
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
  })
  const seen = useRef<Activity[] | undefined>(undefined)
  const report = useRef(onAlert)
  report.current = onAlert
  useEffect(() => {
    if (!data) return
    for (const alert of newAlerts(seen.current, data)) report.current(alert)
    seen.current = data
  }, [data])
  const waiting = data?.filter((a) => a.state === 'waiting').length ?? 0
  useEffect(() => {
    document.title = waiting > 0 ? `(${String(waiting)}) Termless` : 'Termless'
  }, [waiting])
  return new Map((data ?? []).map((a) => [a.id, a.state]))
}

export const canNotify = () => typeof Notification !== 'undefined'

/** A desktop notification, if the user allowed them. */
export function notifyDesktop(title: string, tag: string, onClick: () => void) {
  if (!canNotify() || Notification.permission !== 'granted') return
  try {
    const notification = new Notification(title, { tag })
    notification.addEventListener('click', () => {
      window.focus()
      onClick()
      notification.close()
    })
  } catch {
    // Android browsers allow notifications only from a service worker: the toast remains
  }
}
