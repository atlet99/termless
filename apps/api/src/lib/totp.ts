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

import { getRedisClient, verifyTotpCode } from '@termless/auth'
import { decryptEnvVariable, encryptEnvVariable } from '@termless/shared'

// A code stays valid for the previous, current and next 30 second step
const CODE_LIFETIME_SECONDS = 90
const PLAINTEXT_SECRET = /^[2-7A-Z]+$/

export const sealTotpSecret = (secret: string) => encryptEnvVariable(secret)

/** Secrets stored before encryption was introduced are base32; ciphertext is lowercase hex. */
export const openTotpSecret = (stored: string) =>
  PLAINTEXT_SECRET.test(stored) ? stored : decryptEnvVariable(stored)

/** Verifies a code and burns it, so that an observed code cannot be replayed. */
export async function useTotpCode(
  redisUrl: string,
  userId: string,
  secret: string,
  code: string,
): Promise<boolean> {
  if (!verifyTotpCode(secret, code)) return false
  const redis = await getRedisClient(redisUrl)
  const first = await redis.set(`termless:totp-used:${userId}:${code}`, '1', {
    condition: 'NX',
    expiration: { type: 'EX', value: CODE_LIFETIME_SECONDS },
  })
  return first !== null
}
