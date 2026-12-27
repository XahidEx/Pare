import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { db } from '@/db'
import * as schema from '@/db/schema'

function getOrCreateAuthSecret(): string {
  const fromEnv = process.env.BETTER_AUTH_SECRET?.trim()
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv
  }

  const dataDir = path.resolve(process.cwd(), 'data')
  const secretFile = path.join(dataDir, '.auth-secret')
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true })
    }
    if (fs.existsSync(secretFile)) {
      const saved = fs.readFileSync(secretFile, 'utf8').trim()
      if (saved.length >= 16) return saved
    }
    const generated = crypto.randomBytes(32).toString('hex')
    fs.writeFileSync(secretFile, generated, { mode: 0o600 })
    return generated
  } catch {
    return crypto.randomBytes(32).toString('hex')
  }
}

export const auth = betterAuth({
  appName: 'Pare',
  secret: getOrCreateAuthSecret(),
  baseURL: process.env.PARE_URL?.trim() || 'http://localhost:3000',
  trustedOrigins: [
    process.env.PARE_URL?.trim() || 'http://localhost:3000',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ],
  database: drizzleAdapter(db, {
    provider: 'sqlite',
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  plugins: [tanstackStartCookies()],
})

export function isLocalMode(): boolean {
  return process.env.PARE_LOCAL_MODE === 'true'
}

export function isPublicSiteEnabled(): boolean {
  return process.env.PARE_PUBLIC_SITE === 'true'
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex')
}

export function generateToken(prefix = '', bytes = 24): string {
  return `${prefix}${crypto.randomBytes(bytes).toString('hex')}`
}
