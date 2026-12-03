import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, Role } from '@prisma/client'
import { hashPassword, verifyPassword } from '@termless/auth'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

async function main() {
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL ?? 'admin@example.com'
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD

  if (!adminPassword) {
    console.warn('INITIAL_ADMIN_PASSWORD not set, skipping seed')
    return
  }

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } })
  if (existing) {
    // Opt-in: the password in the environment stays the administrator's password
    const sync = process.env.INITIAL_ADMIN_SYNC_PASSWORD === 'true'
    if (sync && !(await verifyPassword(adminPassword, existing.passwordHash ?? ''))) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { passwordHash: await hashPassword(adminPassword) },
      })
      console.log('Admin password updated from INITIAL_ADMIN_PASSWORD')
      return
    }
    console.log('Admin user already exists, skipping seed')
    return
  }

  const passwordHash = await hashPassword(adminPassword)

  await prisma.user.create({
    data: {
      email: adminEmail,
      displayName: 'Administrator',
      passwordHash,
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
