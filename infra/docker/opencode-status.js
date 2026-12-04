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

// An opencode plugin: tells the web interface what the agent in this terminal is doing.
// opencode treats every export as a plugin, so there is exactly one.
import { execFile } from 'node:child_process'

const COMMAND = 'termless-status'

export const TermlessStatus = async () => {
  // Sessions of subagents finish while the one the user talks to still works
  const children = new Set()
  let queue = Promise.resolve()
  const report = (state) => {
    // One after another: states must arrive in the order they happened. A failure is ignored
    queue = queue.then(() => new Promise((done) => execFile(COMMAND, [state], () => done())))
  }
  return {
    event: async ({ event }) => {
      const { type, properties = {} } = event
      if (properties.info?.parentID) children.add(properties.info.id)
      if (type === 'permission.asked' || type === 'question.asked') report('waiting')
      else if (['permission.replied', 'question.replied', 'question.rejected'].includes(type)) {
        report('working')
      } else if (type === 'session.status' && properties.status?.type === 'busy') {
        report('working')
      } else if (type === 'session.idle' && !children.has(properties.sessionID)) report('done')
      await queue
    },
  }
}
