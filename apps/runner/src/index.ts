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

import { restoreProxy } from './docker.js'
import { buildServer } from './server.js'

const token = process.env.RUNNER_TOKEN
if (!token || token.length < 32) {
  throw new Error('RUNNER_TOKEN of at least 32 characters is required (make token)')
}

const app = await buildServer(token, { level: process.env.LOG_LEVEL ?? 'info' })
// Loopback by default; compose sets HOST so the API can reach it over the private network
await app.listen({
  port: Number(process.env.RUNNER_PORT) || 3001,
  host: process.env.HOST ?? '127.0.0.1',
})

// Also catches a proxy that was replaced while the runner kept running
async function watchProxy(): Promise<void> {
  try {
    await restoreProxy()
  } catch (error) {
    app.log.warn({ error: (error as Error).message }, 'Could not reconnect the egress proxy')
  }
  setTimeout(() => void watchProxy(), 10_000).unref()
}
void watchProxy()

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close()
  })
}
