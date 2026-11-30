import type { FastifyInstance } from 'fastify'
import type { AppConfig } from '../config.js'
import { registerCatalogRoutes } from './catalog.js'
import { registerChatRoutes } from './chat.js'
import { registerFileRoutes } from './files.js'
import { registerOrderRoutes } from './orders.js'
import { registerUserRoutes } from './users.js'
import { registerWalletRoutes } from './wallet.js'

export function registerDomainRoutes(app: FastifyInstance, config: AppConfig) {
  registerCatalogRoutes(app)
  registerOrderRoutes(app, config)
  registerChatRoutes(app)
  registerWalletRoutes(app, config)
  registerFileRoutes(app, config)
  registerUserRoutes(app)
}
