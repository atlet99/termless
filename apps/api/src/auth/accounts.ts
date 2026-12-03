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

import type { Auth } from './better-auth.js'
import type { PrismaClient, Role } from '@prisma/client'

/*
 * What an ADMIN may do to accounts, through better-auth's own storage layer. Its admin plugin is
 * not used: it brings impersonation.
 */

export interface NewAccount {
  email: string
  displayName?: string | undefined
  role: Role
  password: string
}

/** Sign-up is closed: this is the only way an account with a password appears. */
export async function createAccount(auth: Auth, prisma: PrismaClient, account: NewAccount) {
  const context = await auth.$context
  const password = await context.password.hash(account.password)
  const user = await context.internalAdapter.createUser(
    { email: account.email, name: account.displayName ?? account.email, emailVerified: false },
    { method: 'admin' },
  )
  await context.internalAdapter.linkAccount({
    userId: user.id,
    accountId: user.id,
    providerId: 'credential',
    password,
  })
  // Whoever created the account knows its password
  return prisma.user.update({
    where: { id: user.id },
    data: { role: account.role, mustChangePassword: true },
  })
}

export const hasPassword = async (prisma: PrismaClient, userId: string) =>
  !!(await prisma.account.findFirst({ where: { userId, providerId: 'credential' } }))

export async function endAllSessions(auth: Auth, userId: string): Promise<void> {
  const context = await auth.$context
  await context.internalAdapter.deleteUserSessions(userId)
}

/** For a user who lost both the authenticator and the backup codes. */
export async function resetTwoFactor(auth: Auth, prisma: PrismaClient, userId: string) {
  await prisma.twoFactor.deleteMany({ where: { userId } })
  await prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: false } })
  await endAllSessions(auth, userId)
}
