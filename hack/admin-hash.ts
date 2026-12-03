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

// Turns INITIAL_ADMIN_PASSWORD of a local .env into the argon2id hash a server receives instead:
//   make admin-hash
import { chmodSync, readFileSync, writeFileSync } from 'node:fs'

import { hashPassword } from '@termless/auth'

const file = process.argv[2] ?? '.env'
const lines = readFileSync(file, 'utf8').split('\n')
const password = lines
  .find((line) => line.startsWith('INITIAL_ADMIN_PASSWORD='))
  ?.slice('INITIAL_ADMIN_PASSWORD='.length)
if (!password || password.length < 12) {
  throw new Error(`INITIAL_ADMIN_PASSWORD in ${file} must have at least 12 characters`)
}

// Base64: compose would expand the "$" signs of the hash as variables
const hash = Buffer.from(await hashPassword(password)).toString('base64')
const replaced = /^REMOTE_APP_INITIAL_ADMIN_(PASSWORD|PASSWORD_HASH|SYNC_PASSWORD)=/
const kept = lines.filter((line) => !replaced.test(line))
while (kept.at(-1) === '') kept.pop()
kept.push(
  `REMOTE_APP_INITIAL_ADMIN_PASSWORD_HASH=${hash}`,
  // false: a default password, replaced at the first login
  'REMOTE_APP_INITIAL_ADMIN_SYNC_PASSWORD=false',
  '',
)
writeFileSync(file, kept.join('\n'))
chmodSync(file, 0o600)
console.log(`REMOTE_APP_INITIAL_ADMIN_PASSWORD_HASH written to ${file}`)
