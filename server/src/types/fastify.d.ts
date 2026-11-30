import type { PrismaClient, UserRole } from '@prisma/client'
import type { preHandlerHookHandler } from 'fastify'

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; sid: string }
    user: { sub: string; sid: string; iat?: number; exp?: number }
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    auth: { userId: string; role: UserRole; sessionId: string } | null
  }

  interface FastifyInstance {
    prisma: PrismaClient
    authenticate: preHandlerHookHandler
    authorize: (roles: UserRole[]) => preHandlerHookHandler
  }
}
