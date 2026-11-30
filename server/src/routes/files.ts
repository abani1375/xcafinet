import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { UserRole } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { AppConfig } from '../config.js'
import { AppError, badRequest, forbidden, notFound, unauthorized } from '../errors.js'

const allowedMimeTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
])

function cleanFilename(filename: string) {
  const cleaned = filename.normalize('NFKC').replace(/[^\p{L}\p{N}._ -]/gu, '_').trim().slice(0, 180)
  return cleaned || 'attachment'
}

export function registerFileRoutes(app: FastifyInstance, config: AppConfig) {
  app.post('/api/files', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const part = await request.file()
    if (!part) throw badRequest('فایلی برای بارگذاری ارسال نشده است.')
    if (!allowedMimeTypes.has(part.mimetype)) throw badRequest('نوع فایل پشتیبانی نمی‌شود.')

    let buffer: Buffer
    try {
      buffer = await part.toBuffer()
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'FST_REQ_FILE_TOO_LARGE') {
        throw new AppError(413, 'FILE_TOO_LARGE', 'حجم فایل از حد مجاز بیشتر است.')
      }
      throw error
    }
    if (buffer.length === 0) throw badRequest('فایل خالی قابل بارگذاری نیست.')

    const storageKey = randomUUID()
    await mkdir(config.uploadDir, { recursive: true })
    const filePath = join(config.uploadDir, storageKey)
    await writeFile(filePath, buffer, { flag: 'wx' })
    try {
      const asset = await app.prisma.fileAsset.create({
        data: {
          ownerId: request.auth.userId,
          storageKey,
          originalName: cleanFilename(part.filename),
          mimeType: part.mimetype,
          sizeBytes: buffer.length,
        },
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
      })
      return reply.code(201).send(asset)
    } catch (error) {
      await unlink(filePath).catch((cleanupError: NodeJS.ErrnoException) => {
        if (cleanupError.code !== 'ENOENT') request.log.error({ err: cleanupError }, 'Could not remove an orphaned upload')
      })
      throw error
    }
  })

  app.get('/api/files/:id', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const asset = await app.prisma.fileAsset.findUnique({
      where: { id },
      select: {
        ownerId: true,
        storageKey: true,
        originalName: true,
        mimeType: true,
        message: { select: { conversationId: true } },
        printOrder: { select: { order: { select: { operatorId: true } } } },
      },
    })
    if (!asset) throw notFound('فایل پیدا نشد.')
    let allowed = request.auth.role === UserRole.ADMIN || asset.ownerId === request.auth.userId
    if (!allowed && request.auth.role === UserRole.OPERATOR && asset.printOrder?.order.operatorId === request.auth.userId) allowed = true
    if (!allowed && asset.message?.conversationId) {
      allowed = (await app.prisma.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId: asset.message.conversationId, userId: request.auth.userId } },
        select: { userId: true },
      })) !== null
    }
    if (!allowed) throw forbidden()

    reply
      .header('content-type', asset.mimeType)
      .header('content-disposition', `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(asset.originalName)}`)
      .header('cache-control', 'private, no-store')
      .header('x-content-type-options', 'nosniff')
    return reply.send(createReadStream(join(config.uploadDir, asset.storageKey)))
  })

  app.delete('/api/files/:id', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const asset = await app.prisma.fileAsset.findUnique({
      where: { id },
      select: { ownerId: true, storageKey: true, messageId: true, printOrderId: true },
    })
    if (!asset) throw notFound('فایل پیدا نشد.')
    if (asset.ownerId !== request.auth.userId) throw forbidden()
    if (asset.messageId || asset.printOrderId) throw badRequest('فایل متصل به پیام یا سفارش قابل حذف نیست.')

    await app.prisma.fileAsset.delete({ where: { id } })
    try {
      await unlink(join(config.uploadDir, asset.storageKey))
    } catch (error) {
      if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'ENOENT') throw error
    }
    return reply.code(204).send()
  })
}
