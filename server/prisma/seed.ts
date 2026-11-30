import { UserRole } from '@prisma/client'
import { normalizeIranianPhone } from '../src/auth.js'
import { loadConfig } from '../src/config.js'
import { createDatabase } from '../src/db.js'

const config = loadConfig()
const phone = normalizeIranianPhone(config.bootstrapAdminPhone)
if (!phone) throw new Error('Set BOOTSTRAP_ADMIN_PHONE to a valid Iranian mobile number before seeding.')

const database = createDatabase(config.databaseUrl)
try {
  const admin = await database.client.user.upsert({
    where: { phone },
    create: { phone, role: UserRole.ADMIN },
    update: { role: UserRole.ADMIN, isActive: true },
    select: { id: true, phone: true, role: true },
  })
  console.info(`Bootstrap administrator is ready: ${admin.id} (${admin.role}).`)
} finally {
  await database.close()
}
