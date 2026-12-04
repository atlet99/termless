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

import { defineConfig } from '@playwright/test'

/** Browser checks against a running stack: `make e2e` starts one, runs them and removes it. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test_results/e2e',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_URL ?? 'http://localhost:8090',
    viewport: { width: 1400, height: 850 },
    // The interface follows the system until a theme is chosen
    colorScheme: 'dark',
    screenshot: 'only-on-failure',
  },
})
