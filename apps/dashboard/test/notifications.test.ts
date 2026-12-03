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

import { describe, expect, it } from 'vitest'
import { noticeKey } from '../src/lib/notifications'

const event = (type: string, data: Record<string, unknown> = {}) => ({ type, data, timestamp: '' })

describe('noticeKey', () => {
  it('speaks only of what happened without the user', () => {
    expect(noticeKey(event('task.done'))).toBe('tasks.doneAlert')
    expect(noticeKey(event('session.terminated', { reason: 'idle' }))).toBe('toast.sessionExpired')
    expect(noticeKey(event('session.terminated'))).toBeUndefined()
    expect(noticeKey(event('session.created'))).toBeUndefined()
  })
})
