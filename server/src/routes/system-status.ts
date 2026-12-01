import { readFile, statfs } from 'node:fs/promises'
import { availableParallelism, freemem, hostname, loadavg, platform, release, totalmem, uptime } from 'node:os'
import { resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { UserRole } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import type { AppConfig } from '../config.js'

type CpuCounters = {
  usageMicroseconds: number | null
  processMicroseconds: number
  at: number
}

type NetworkCounters = {
  receivedBytes: number
  sentBytes: number
}

let previousCpuCounters: CpuCounters | null = null
let previousNetworkCounters: (NetworkCounters & { at: number }) | null = null

function isUnavailableSystemResource(error: unknown) {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false
  return ['EACCES', 'EINVAL', 'EIO', 'ENOENT', 'ENOSYS', 'ENOTDIR', 'ENOTSUP', 'EPERM'].includes(String(error.code))
}

async function readOptionalText(path: string) {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (isUnavailableSystemResource(error)) return null
    throw error
  }
}

function parseInteger(value: string | null) {
  if (!value) return null
  const parsed = Number(value.trim())
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}

function countCpuSetCores(value: string | null) {
  if (!value) return null
  let count = 0
  for (const range of value.trim().split(',')) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(range)
    if (!match) return null
    const start = Number(match[1])
    const end = Number(match[2] ?? match[1])
    if (end < start) return null
    count += end - start + 1
  }
  return count > 0 ? count : null
}

async function readCpuLimits() {
  const [v2Max, v2Cpuset, v1Quota, v1Period, v1Cpuset] = await Promise.all([
    readOptionalText('/sys/fs/cgroup/cpu.max'),
    readOptionalText('/sys/fs/cgroup/cpuset.cpus.effective'),
    readOptionalText('/sys/fs/cgroup/cpu/cpu.cfs_quota_us'),
    readOptionalText('/sys/fs/cgroup/cpu/cpu.cfs_period_us'),
    readOptionalText('/sys/fs/cgroup/cpuset/cpuset.cpus'),
  ])
  const availableCores = Math.max(1, availableParallelism())
  const v2Values = v2Max?.trim().split(/\s+/) ?? []
  const v2Quota = v2Values[0] === 'max' ? null : parseInteger(v2Values[0] ?? null)
  const v2Period = parseInteger(v2Values[1] ?? null)
  const v1QuotaValue = v1Quota?.trim() === '-1' ? null : parseInteger(v1Quota)
  const v1PeriodValue = parseInteger(v1Period)
  const quotaCores = v2Quota !== null && v2Period
    ? v2Quota / v2Period
    : v1QuotaValue !== null && v1PeriodValue
      ? v1QuotaValue / v1PeriodValue
      : null
  const cpusetCores = countCpuSetCores(v2Cpuset) ?? countCpuSetCores(v1Cpuset)
  const effectiveCores = Math.max(0.01, quotaCores ?? cpusetCores ?? availableCores)

  return { availableCores, effectiveCores, quotaCores }
}

async function readCpuUsageMicroseconds() {
  const [v2Stats, v1Usage] = await Promise.all([
    readOptionalText('/sys/fs/cgroup/cpu.stat'),
    readOptionalText('/sys/fs/cgroup/cpuacct/cpuacct.usage'),
  ])
  const usageLine = v2Stats?.split(/\r?\n/).find((line) => line.startsWith('usage_usec '))
  const v2Usage = parseInteger(usageLine?.split(/\s+/)[1] ?? null)
  if (v2Usage !== null) return v2Usage
  const v1UsageNanoseconds = parseInteger(v1Usage)
  return v1UsageNanoseconds === null ? null : Math.floor(v1UsageNanoseconds / 1000)
}

async function readMemoryUsage() {
  const [v2Max, v2Current, v1Limit, v1Usage] = await Promise.all([
    readOptionalText('/sys/fs/cgroup/memory.max'),
    readOptionalText('/sys/fs/cgroup/memory.current'),
    readOptionalText('/sys/fs/cgroup/memory/memory.limit_in_bytes'),
    readOptionalText('/sys/fs/cgroup/memory/memory.usage_in_bytes'),
  ])
  const v2Limit = v2Max?.trim() === 'max' ? null : parseInteger(v2Max)
  const v2Used = parseInteger(v2Current)
  const v1LimitValue = parseInteger(v1Limit)
  const v1Used = parseInteger(v1Usage)
  const v1LimitIsReal = v1LimitValue !== null && v1LimitValue <= totalmem()
  const cgroupLimit = v2Limit ?? (v1LimitIsReal ? v1LimitValue : null)
  const cgroupUsed = v2Limit !== null ? v2Used : v1LimitIsReal ? v1Used : null
  const cgroupMemoryAvailable = cgroupLimit !== null && cgroupUsed !== null
  const limitBytes = cgroupMemoryAvailable ? cgroupLimit : totalmem()
  const usedBytes = cgroupMemoryAvailable ? cgroupUsed : Math.max(0, totalmem() - freemem())

  return {
    usedBytes,
    totalBytes: limitBytes,
    availableBytes: Math.max(0, limitBytes - usedBytes),
    source: cgroupMemoryAvailable ? 'cgroup' as const : 'system' as const,
  }
}

async function readFilesystemUsage(path: string) {
  try {
    const filesystem = await statfs(path)
    const totalBytes = filesystem.blocks * filesystem.bsize
    const usedBytes = (filesystem.blocks - filesystem.bfree) * filesystem.bsize
    const availableBytes = filesystem.bavail * filesystem.bsize
    return {
      available: true,
      totalBytes,
      usedBytes,
      availableBytes,
      usagePercent: totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 1000) / 10) : null,
    }
  } catch (error) {
    if (isUnavailableSystemResource(error)) {
      return { available: false, totalBytes: null, usedBytes: null, availableBytes: null, usagePercent: null }
    }
    throw error
  }
}

async function readNetworkCounters(): Promise<NetworkCounters | null> {
  const contents = await readOptionalText('/proc/net/dev')
  if (contents === null) return null
  let receivedBytes = 0
  let sentBytes = 0
  for (const line of contents.split(/\r?\n/).slice(2)) {
    const [interfaceName, counters] = line.split(':')
    if (!interfaceName || !counters || interfaceName.trim() === 'lo') continue
    const values = counters.trim().split(/\s+/).map(Number)
    if (values.length < 9 || values.some((value) => !Number.isFinite(value))) continue
    receivedBytes += values[0]
    sentBytes += values[8]
  }
  return { receivedBytes, sentBytes }
}

function percentage(used: number, total: number) {
  return total > 0 ? Math.min(100, Math.round((used / total) * 1000) / 10) : null
}

function registerAdminRoute(app: FastifyInstance) {
  return { preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])] }
}

export function registerSystemStatusRoutes(app: FastifyInstance, config: AppConfig, apiRateLimitPerMinute: number) {
  app.get('/api/admin/security-status', registerAdminRoute(app), async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    return {
      sampledAt: new Date().toISOString(),
      features: [
        {
          id: 'https',
          title: 'ارتباط HTTPS',
          status: request.protocol === 'https' ? 'active' : 'attention',
          details: request.protocol === 'https' ? 'درخواست فعلی از مسیر امن HTTPS رسیده است.' : 'درخواست فعلی از مسیر HTTPS عبور نکرده است.',
        },
        {
          id: 'auth',
          title: 'احراز هویت و مجوز مدیر',
          status: 'active',
          details: `توکن امضاشده و نشست معتبر با نقش مدیر بررسی می‌شود؛ عمر توکن دسترسی ${config.accessTokenMinutes} دقیقه است.`,
        },
        {
          id: 'rate-limit',
          title: 'محدودسازی درخواست API',
          status: 'active',
          details: `سقف عمومی API برابر ${apiRateLimitPerMinute} درخواست در هر دقیقه است.`,
        },
        {
          id: 'security-headers',
          title: 'هدرهای امنیتی API',
          status: 'active',
          details: 'هدرهای استاندارد Helmet فعال‌اند؛ هدر CSP برای پاسخ‌های API پیکربندی نشده است.',
        },
        {
          id: 'cors',
          title: 'فهرست مجاز CORS',
          status: config.corsOrigins.length > 0 ? 'active' : 'attention',
          details: config.corsOrigins.length > 0
            ? `${config.corsOrigins.length} مبدأ مجاز در پیکربندی سرور ثبت شده است.`
            : 'هیچ مبدأ مجازی در پیکربندی سرور ثبت نشده است.',
        },
        {
          id: 'secret-encryption',
          title: 'رمزگذاری اعتبارنامه‌های ذخیره‌شده',
          status: config.bankDataEncryptionKey ? 'active' : 'attention',
          details: config.bankDataEncryptionKey
            ? 'کلید رمزگذاری سرور پیکربندی شده است؛ مقدار آن در این داشبورد نمایش داده نمی‌شود.'
            : 'کلید رمزگذاری سرور پیکربندی نشده است.',
        },
      ],
      externalControls: [
        {
          id: 'waf',
          title: 'WAF و مقابله با DDoS',
          status: 'not-observed',
          details: 'این برنامه تله‌متری یا وضعیت WAF بیرونی را دریافت نمی‌کند.',
        },
        {
          id: 'security-alerts',
          title: 'سامانهٔ هشدار امنیتی',
          status: 'not-observed',
          details: 'منبع هشدار امنیتی بیرونی به API متصل نشده است.',
        },
      ],
    }
  })

  app.get('/api/admin/server-status', registerAdminRoute(app), async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    const sampledAt = Date.now()
    const [cpuLimits, cpuUsageMicroseconds, memory, rootFilesystem, uploadsFilesystem, network] = await Promise.all([
      readCpuLimits(),
      readCpuUsageMicroseconds(),
      readMemoryUsage(),
      readFilesystemUsage('/'),
      readFilesystemUsage(resolve(config.uploadDir)),
      readNetworkCounters(),
    ])
    const processCpu = process.cpuUsage()
    const processCpuMicroseconds = processCpu.user + processCpu.system
    const elapsedMicroseconds = previousCpuCounters ? Math.max(1, (sampledAt - previousCpuCounters.at) * 1000) : null
    const containerCpuDelta = cpuUsageMicroseconds !== null
      && previousCpuCounters !== null
      && previousCpuCounters.usageMicroseconds !== null
      ? Math.max(0, cpuUsageMicroseconds - previousCpuCounters.usageMicroseconds)
      : null
    const processCpuDelta = previousCpuCounters
      ? Math.max(0, processCpuMicroseconds - previousCpuCounters.processMicroseconds)
      : null
    const cpuDelta = containerCpuDelta ?? processCpuDelta
    const cpuUsagePercent = cpuDelta !== null && elapsedMicroseconds !== null
      ? Math.min(100, Math.round((cpuDelta / (elapsedMicroseconds * cpuLimits.effectiveCores)) * 1000) / 10)
      : null
    const networkElapsedSeconds = previousNetworkCounters
      ? Math.max(0.001, (sampledAt - previousNetworkCounters.at) / 1000)
      : null
    const receiveRate = network && previousNetworkCounters && networkElapsedSeconds
      ? Math.max(0, (network.receivedBytes - previousNetworkCounters.receivedBytes) / networkElapsedSeconds)
      : null
    const sendRate = network && previousNetworkCounters && networkElapsedSeconds
      ? Math.max(0, (network.sentBytes - previousNetworkCounters.sentBytes) / networkElapsedSeconds)
      : null
    previousCpuCounters = { usageMicroseconds: cpuUsageMicroseconds, processMicroseconds: processCpuMicroseconds, at: sampledAt }
    previousNetworkCounters = network ? { ...network, at: sampledAt } : null
    const processMemory = process.memoryUsage()
    const databaseStart = performance.now()
    let databaseReady = true
    try {
      await app.prisma.$queryRaw`SELECT 1`
    } catch (error) {
      databaseReady = false
      request.log.error({ err: error }, 'Server monitor could not reach the database')
    }

    return {
      sampledAt: new Date(sampledAt).toISOString(),
      runtime: {
        hostname: hostname(),
        nodeVersion: process.version,
        platform: `${platform()} ${release()}`,
        architecture: process.arch,
        hostUptimeSeconds: Math.floor(uptime()),
        processUptimeSeconds: Math.floor(process.uptime()),
      },
      cpu: {
        usagePercent: cpuUsagePercent,
        availableCores: cpuLimits.availableCores,
        effectiveCores: Math.round(cpuLimits.effectiveCores * 100) / 100,
        loadAverage: loadavg(),
      },
      memory: {
        ...memory,
        usagePercent: percentage(memory.usedBytes, memory.totalBytes),
        source: memory.source,
        processRssBytes: processMemory.rss,
        processHeapUsedBytes: processMemory.heapUsed,
        processHeapTotalBytes: processMemory.heapTotal,
      },
      storage: {
        root: rootFilesystem,
        uploads: uploadsFilesystem,
      },
      network: {
        available: network !== null,
        receivedBytes: network?.receivedBytes ?? null,
        sentBytes: network?.sentBytes ?? null,
        receiveBytesPerSecond: receiveRate === null ? null : Math.round(receiveRate),
        sendBytesPerSecond: sendRate === null ? null : Math.round(sendRate),
      },
      database: {
        ready: databaseReady,
        responseTimeMs: databaseReady ? Math.round((performance.now() - databaseStart) * 10) / 10 : null,
      },
      scope: 'منابع سیستم در دسترس کانتینر API؛ پردازنده و حافظه با محدودیت‌های cgroup، دیسک مسیرهای متصل و شبکهٔ فضای نام کانتینر.',
    }
  })
}
