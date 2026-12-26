import fs from 'node:fs'
import path from 'node:path'
import { createClient, type Client } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import * as schema from './schema'
import { BASELINE_FX_RATES_USD } from '@/lib/currencies'

export function resolveDatabaseUrl(): string {
  const raw = process.env.DATABASE_URL?.trim() || 'file:./data/pare.db'
  if (raw.startsWith('file:')) {
    const filePath = raw.slice('file:'.length)
    const resolved = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(process.cwd(), filePath)
    const dir = path.dirname(resolved)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    return `file:${resolved}`
  }
  return raw
}

export const databaseUrl = resolveDatabaseUrl()

export const libsqlClient: Client = createClient({
  url: databaseUrl,
  authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
})

export const db = drizzle(libsqlClient, { schema })

interface Migration {
  id: string
  statements: string[]
}

// Append-only tracked migrations guarantee zero-data-loss upgrades across releases
const MIGRATIONS: Migration[] = [
  {
    id: '0001_initial_schema',
    statements: [
      `CREATE TABLE IF NOT EXISTS user (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        email_verified INTEGER NOT NULL DEFAULT 0,
        image TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS session (
        id TEXT PRIMARY KEY NOT NULL,
        expires_at INTEGER NOT NULL,
        token TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        ip_address TEXT,
        user_agent TEXT,
        user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS account (
        id TEXT PRIMARY KEY NOT NULL,
        account_id TEXT NOT NULL,
        provider_id TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
        access_token TEXT,
        refresh_token TEXT,
        id_token TEXT,
        access_token_expires_at INTEGER,
        refresh_token_expires_at INTEGER,
        scope TEXT,
        password TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS verification (
        id TEXT PRIMARY KEY NOT NULL,
        identifier TEXT NOT NULL,
        value TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER,
        updated_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL DEFAULT 'personal',
        default_currency TEXT NOT NULL DEFAULT 'USD',
        date_format TEXT NOT NULL DEFAULT 'MMM d, yyyy',
        calendar_token TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS workspace_members (
        id TEXT PRIMARY KEY NOT NULL,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT 'owner',
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_workspace_members_user ON workspace_members(user_id)`,
      `CREATE INDEX IF NOT EXISTS idx_workspace_members_ws ON workspace_members(workspace_id)`,
      `CREATE TABLE IF NOT EXISTS subscriptions (
        id TEXT PRIMARY KEY NOT NULL,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        plan TEXT,
        category TEXT NOT NULL DEFAULT 'Software',
        status TEXT NOT NULL DEFAULT 'active',
        amount_cents INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'USD',
        billing_cycle TEXT NOT NULL DEFAULT 'monthly',
        cycle_days INTEGER,
        split_count INTEGER NOT NULL DEFAULT 1,
        paid_by TEXT,
        next_renewal_date TEXT NOT NULL,
        started_date TEXT,
        trial_ends_date TEXT,
        minimum_term_end_date TEXT,
        cancellation_notice_days INTEGER,
        autopay INTEGER NOT NULL DEFAULT 1,
        cancel_url TEXT,
        website_url TEXT,
        icon_slug TEXT,
        accent_color TEXT,
        customer_number TEXT,
        contract_number TEXT,
        notes TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_subscriptions_workspace ON subscriptions(workspace_id)`,
      `CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status)`,
      `CREATE INDEX IF NOT EXISTS idx_subscriptions_renewal ON subscriptions(next_renewal_date)`,
      `CREATE TABLE IF NOT EXISTS price_history (
        id TEXT PRIMARY KEY NOT NULL,
        subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
        amount_cents INTEGER NOT NULL,
        currency TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        note TEXT,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_price_history_sub ON price_history(subscription_id)`,
      `CREATE TABLE IF NOT EXISTS fx_rates (
        currency TEXT PRIMARY KEY NOT NULL,
        rate REAL NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS notification_channels (
        id TEXT PRIMARY KEY NOT NULL,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        name TEXT NOT NULL,
        config_json TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        days_before INTEGER NOT NULL DEFAULT 3,
        notify_trials INTEGER NOT NULL DEFAULT 1,
        notify_cancel_deadlines INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_notifications_ws ON notification_channels(workspace_id)`,
      `CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY NOT NULL,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        last_used_at INTEGER,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_api_keys_ws ON api_keys(workspace_id)`,
    ],
  },
  {
    id: '0002_notification_log',
    statements: [
      `CREATE TABLE IF NOT EXISTS notification_log (
        id TEXT PRIMARY KEY NOT NULL,
        channel_id TEXT NOT NULL REFERENCES notification_channels(id) ON DELETE CASCADE,
        dedupe_key TEXT NOT NULL UNIQUE,
        sent_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_notification_log_ch ON notification_log(channel_id)`,
    ],
  },
]

let bootstrapPromise: Promise<void> | null = null
let shutdownHooksInstalled = false

function installShutdownHooks() {
  if (shutdownHooksInstalled) return
  shutdownHooksInstalled = true

  const cleanup = () => {
    try {
      libsqlClient.close()
    } catch {
      // ignore close errors during exit
    }
  }

  process.once('SIGTERM', cleanup)
  process.once('SIGINT', cleanup)
}

export function ensureDatabase(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      installShutdownHooks()
      await libsqlClient.execute('PRAGMA foreign_keys = ON')

      if (databaseUrl.startsWith('file:')) {
        try {
          await libsqlClient.execute('PRAGMA journal_mode = WAL')
          await libsqlClient.execute('PRAGMA busy_timeout = 5000')
          await libsqlClient.execute('PRAGMA synchronous = NORMAL')
        } catch {
          // Non-fatal on network mounts (NFS/SMB) where WAL is unsupported
        }
      }

      await libsqlClient.execute(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          id TEXT PRIMARY KEY NOT NULL,
          applied_at INTEGER NOT NULL
        )
      `)

      const appliedRes = await libsqlClient.execute('SELECT id FROM schema_migrations')
      const applied = new Set(appliedRes.rows.map((r) => String(r.id)))

      for (const migration of MIGRATIONS) {
        if (applied.has(migration.id)) continue
        for (const sql of migration.statements) {
          await libsqlClient.execute(sql)
        }
        await libsqlClient.execute({
          sql: 'INSERT OR IGNORE INTO schema_migrations (id, applied_at) VALUES (?, ?)',
          args: [migration.id, Math.floor(Date.now() / 1000)],
        })
      }

      const existingFx = await libsqlClient.execute('SELECT COUNT(*) as cnt FROM fx_rates')
      const count = Number(existingFx.rows[0]?.cnt ?? 0)
      if (count === 0) {
        const now = Math.floor(Date.now() / 1000)
        for (const [currency, rate] of Object.entries(BASELINE_FX_RATES_USD)) {
          await libsqlClient.execute({
            sql: 'INSERT OR IGNORE INTO fx_rates (currency, rate, updated_at) VALUES (?, ?, ?)',
            args: [currency, rate, now],
          })
        }
      }
    })().catch((err) => {
      bootstrapPromise = null
      throw err
    })
  }
  return bootstrapPromise
}
