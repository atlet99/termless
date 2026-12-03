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

import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    // in-memory Redis, so the integration tests need no running services
    alias: { redis: new URL('test/fake-redis.ts', import.meta.url).pathname },
  },
  test: {
    server: { deps: { inline: [/@termless/] } },
    /* eslint-disable @typescript-eslint/naming-convention -- environment variables */
    env: {
      REDIS_URL: 'redis://fake',
      ENCRYPTION_KEY: '0'.repeat(64),
    },
    /* eslint-enable @typescript-eslint/naming-convention */
    globals: true,
    environment: 'node',
    include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'dist/', 'test/'],
    },
  },
})
