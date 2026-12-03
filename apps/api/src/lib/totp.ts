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

import { createHash, randomInt } from 'node:crypto'

import { getRedisClient, verifyTotpCode } from '@termless/auth'
import { decryptEnvVariable, encryptEnvVariable } from '@termless/shared'

import type { PrismaClient, User } from '@prisma/client'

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

// eslint-disable-next-line no-secrets/no-secrets -- letters and digits that cannot be confused
const BACKUP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
// 10 random characters are far beyond guessing at the login rate limit: a fast hash is enough
const backupHash = (code: string) =>
  createHash('sha256').update(code.toLowerCase().replaceAll('-', '')).digest('hex')

/** One-time codes for a lost phone: shown once, only their hashes are stored. */
export function newBackupCodes(count = 8): { codes: string[]; hashes: string[] } {
  const part = () =>
    Array.from({ length: 5 }, () => BACKUP_ALPHABET[randomInt(BACKUP_ALPHABET.length)]).join('')
  const codes = Array.from({ length: count }, () => `${part()}-${part()}`)
  return { codes, hashes: codes.map((code) => backupHash(code)) }
}

/** The second factor of a user with 2FA: an authenticator code, or a backup code that is used up. */
export async function useSecondFactor(
  prisma: PrismaClient,
  redisUrl: string,
  user: User,
  code: string,
): Promise<boolean> {
  if (/^\d{6}$/.test(code)) {
    return useTotpCode(redisUrl, user.id, openTotpSecret(user.totpSecret ?? ''), code)
  }
  const used = backupHash(code)
  // The condition makes two concurrent logins with one code lose all but one
  const { count } = await prisma.user.updateMany({
    where: { id: user.id, totpBackupCodes: { has: used } },
    data: { totpBackupCodes: user.totpBackupCodes.filter((hash) => hash !== used) },
  })
  return count === 1
}
