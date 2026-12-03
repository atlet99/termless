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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'
import { api } from '../lib/api'

interface HealthData {
  uptime: number
  version: string
}

interface ReadyData {
  status: string
  checks: Record<string, { status: string; latencyMs?: number; freeGb?: number }>
}

interface Stats {
  running: boolean
  cpuPercent: number
  memoryPercent: number
  memory: string
  processes: number
}

const POLL_MS = 10_000
const HISTORY = 30
const LABEL = 'text-[10px] text-[var(--color-text-dim)]'
const VALUE = 'text-[10px] text-[var(--color-text)] font-mono'
const CELL = { borderRight: '1px solid var(--color-border-muted)' }

function Sparkline({
  data,
  color,
  height = 40,
}: {
  data: number[]
  color: string
  height?: number
}) {
  const chartData = data.map((value, i) => ({ i, value }))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={chartData} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
        <defs>
          <linearGradient id={`grad-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={color} stopOpacity={0.3} />
            <stop offset="95%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey="value"
          stroke={color}
          fill={`url(#grad-${color.replace('#', '')})`}
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

function StatusBar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="h-1 bg-[var(--color-surface-3)] rounded-full overflow-hidden">
      <div
        className="h-full rounded-full transition-all"
        style={{ width: `${Math.min(pct, 100)}%`, background: color }}
      />
    </div>
  )
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function SystemPanel() {
  const { t } = useTranslation()
  const [cpuHistory, setCpuHistory] = useState<number[]>([])

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: () => api.get<HealthData>('/health'),
    refetchInterval: POLL_MS,
  })
  const { data: ready } = useQuery({
    queryKey: ['ready'],
    queryFn: () => api.get<ReadyData>('/ready'),
    refetchInterval: POLL_MS,
  })
  const { data: stats } = useQuery({
    queryKey: ['stats'],
    queryFn: async () => {
      const next = await api.get<Stats>('/api/v1/me/stats')
      setCpuHistory((history) => [...history, next.cpuPercent].slice(-HISTORY))
      return next
    },
    refetchInterval: POLL_MS,
  })

  const dbCheck = ready?.checks.database
  const redisCheck = ready?.checks.redis
  const freeGb = ready?.checks.disk?.freeGb
  const running = stats?.running === true

  return (
    <div
      className="h-full flex flex-col bg-[var(--color-surface)]"
      style={{ borderTop: '1px solid var(--color-border)' }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 h-8 flex-shrink-0"
        style={{ borderBottom: '1px solid var(--color-border-muted)' }}
      >
        <span className="text-[10px] text-[var(--color-text-dim)] uppercase tracking-widest font-medium">
          {t('system.title')}
        </span>
        {health && (
          <span className={LABEL}>
            {t('system.uptime')} <span className={VALUE}>{formatUptime(health.uptime)}</span> · v
            {health.version}
          </span>
        )}
      </div>

      {/* The user's own container, and free space on the server */}
      <div className="flex-1 grid grid-cols-4 overflow-hidden">
        <div className="p-3" style={CELL}>
          <div className="flex items-center justify-between mb-2">
            <span className={LABEL}>CPU</span>
            <span className={VALUE}>{running ? `${stats.cpuPercent.toFixed(0)}%` : '—'}</span>
          </div>
          <Sparkline data={cpuHistory} color="#7aa2f7" height={60} />
        </div>
        <div className="p-3 flex flex-col gap-2" style={CELL}>
          <span className={LABEL}>{t('system.memory')}</span>
          <span className={VALUE}>{running ? stats.memory : t('system.stopped')}</span>
          <StatusBar pct={stats?.memoryPercent ?? 0} color="var(--color-green)" />
        </div>
        <div className="p-3 flex flex-col gap-2" style={CELL}>
          <span className={LABEL}>{t('system.processes')}</span>
          <span className={VALUE}>{running ? stats.processes : '—'}</span>
        </div>
        <div className="p-3 flex flex-col gap-2">
          <span className={LABEL}>{t('system.serverDisk')}</span>
          <span className={VALUE}>
            {freeGb === undefined ? '—' : `${freeGb} GB ${t('system.free')}`}
          </span>
        </div>
      </div>

      {/* Service status */}
      <div
        className="flex items-center gap-4 px-4 h-7 flex-shrink-0"
        style={{ borderTop: '1px solid var(--color-border-muted)' }}
      >
        <span className="text-[10px] text-[var(--color-text-dim)]">Services:</span>
        {dbCheck && (
          <span className="flex items-center gap-1">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                background: dbCheck.status === 'ok' ? 'var(--color-green)' : 'var(--color-red)',
              }}
            />
            <span className="text-[10px] text-[var(--color-text-dim)] font-mono">
              DB {dbCheck.latencyMs}ms
            </span>
          </span>
        )}
        {redisCheck && (
          <span className="flex items-center gap-1">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                background: redisCheck.status === 'ok' ? 'var(--color-green)' : 'var(--color-red)',
              }}
            />
            <span className="text-[10px] text-[var(--color-text-dim)] font-mono">
              Redis {redisCheck.latencyMs}ms
            </span>
          </span>
        )}
        {ready?.status && (
          <span className="flex items-center gap-1">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                background:
                  ready.status === 'ok'
                    ? 'var(--color-green)'
                    : ready.status === 'degraded'
                      ? 'var(--color-yellow)'
                      : 'var(--color-red)',
              }}
            />
            <span className="text-[10px] text-[var(--color-text-dim)] font-mono">
              {ready.status}
            </span>
          </span>
        )}
      </div>
    </div>
  )
}
