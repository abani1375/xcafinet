import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'
import { Pool } from 'pg'

export function createDatabase(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl, max: 10 })
  const adapter = new PrismaPg(pool)
  const client = new PrismaClient({ adapter })
  return {
    client,
    close: async () => {
      await client.$disconnect()
      await pool.end()
    },
  }
}

export type DatabaseClient = ReturnType<typeof createDatabase>['client']
