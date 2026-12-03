import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, Role } from '@prisma/client'
import { hashPassword, verifyPassword } from '@termless/auth'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

/** A ready argon2id hash (base64) replaces the plain password: a server never learns it. */
function givenHash(): string | undefined {
  const encoded = process.env.INITIAL_ADMIN_PASSWORD_HASH
  if (!encoded) return undefined
  const hash = Buffer.from(encoded, 'base64').toString()
  if (!hash.startsWith('$argon2id$')) {
    throw new Error('INITIAL_ADMIN_PASSWORD_HASH is not a base64 argon2id hash')
  }
  return hash
}

async function main() {
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL ?? 'admin@example.com'
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD
  const hash = givenHash()

  if (!hash && !adminPassword) {
    console.warn('INITIAL_ADMIN_PASSWORD not set, skipping seed')
    return
  }
  const newHash = async () => hash ?? hashPassword(adminPassword ?? '')
  const sync = process.env.INITIAL_ADMIN_SYNC_PASSWORD === 'true'

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } })
  if (existing) {
    // Opt-in: the password in the environment stays the administrator's password
    const current = existing.passwordHash ?? ''
    const matches = hash ? current === hash : await verifyPassword(adminPassword ?? '', current)
    if (sync && !matches) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { passwordHash: await newHash(), mustChangePassword: false },
      })
      console.log('Admin password updated from the environment')
      return
    }
    console.log('Admin user already exists, skipping seed')
    return
  }

  await prisma.user.create({
    data: {
      email: adminEmail,
      displayName: 'Administrator',
      passwordHash: await newHash(),
      // A default password lasts until the first login, unless the environment owns it
      mustChangePassword: !sync,
      role: Role.ADMIN,
    },
  })

  console.log(`Seeded admin user: ${adminEmail}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
