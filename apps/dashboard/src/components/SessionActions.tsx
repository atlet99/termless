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
import { ShareDialog } from './ShareDialog'

interface SessionActionsProps {
  sessionId: string
  recording: boolean
  onToggleRecording: () => void
}

/** Share and record buttons of the open terminal. */
export function SessionActions({ sessionId, recording, onToggleRecording }: SessionActionsProps) {
  const [sharing, setSharing] = useState(false)

  return (
    <>
      <button
        type="button"
        className="w-8 h-8 flex items-center justify-center rounded text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)] transition-colors"
        title="Share session"
        aria-label="Share session"
        onClick={() => {
          setSharing((v) => !v)
        }}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M11 3.5a1.5 1.5 0 110 .01M4.5 8a1.5 1.5 0 110 .01M11 12.5a1.5 1.5 0 110 .01M5.9 7.1l4.2-2.6M5.9 9l4.2 2.6" />
        </svg>
      </button>
      <button
        type="button"
        className="w-8 h-8 flex items-center justify-center rounded text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-selection-hover)] transition-colors"
        title={recording ? 'Stop recording' : 'Record session'}
        aria-label={recording ? 'Stop recording' : 'Record session'}
        aria-pressed={recording}
        onClick={onToggleRecording}
        style={recording ? { color: 'var(--color-red)' } : undefined}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="8" cy="8" r="5.5" />
          <circle cx="8" cy="8" r="3" fill="currentColor" stroke="none" />
        </svg>
      </button>
      {sharing && (
        <ShareDialog
          key={sessionId}
          sessionId={sessionId}
          onClose={() => {
            setSharing(false)
          }}
        />
      )}
    </>
  )
}
