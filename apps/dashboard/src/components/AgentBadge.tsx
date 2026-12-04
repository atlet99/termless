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
import { AGENT_COLORS, type AgentState } from '../lib/agent-activity'

const SIGNS: Record<AgentState, string> = { working: '●', waiting: '!', done: '✓' }

export function AgentBadge({ state }: { state: AgentState }) {
  const { t } = useTranslation()
  const label = t(`agent.${state}`)
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`text-[0.6875rem] font-bold leading-none ${state === 'working' ? 'animate-pulse' : ''}`}
      style={{ color: AGENT_COLORS[state] }}
    >
      {SIGNS[state]}
    </span>
  )
}
