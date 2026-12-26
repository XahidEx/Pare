import { sqliteTable, text, integer, real, index } from 'drizzle-orm/sqlite-core'

// --- Better Auth core tables ---

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),
})

// --- Pare domain tables ---

export const workspaces = sqliteTable('workspaces', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  type: text('type', { enum: ['personal', 'household'] }).notNull().default('personal'),
  defaultCurrency: text('default_currency').notNull().default('USD'),
  dateFormat: text('date_format', {
    enum: ['MMM d, yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd', 'dd.MM.yyyy'],
  })
    .notNull()
    .default('MMM d, yyyy'),
  calendarToken: text('calendar_token').notNull().unique(),
  createdBy: text('created_by')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
})

export const workspaceMembers = sqliteTable(
  'workspace_members',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'member'] }).notNull().default('owner'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  },
  (table) => [
    index('idx_workspace_members_user').on(table.userId),
    index('idx_workspace_members_ws').on(table.workspaceId),
  ],
)

export type BillingCycle =
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'yearly'
  | 'custom'

export type SubscriptionStatus = 'active' | 'trial' | 'paused' | 'cancelled'

export const subscriptions = sqliteTable(
  'subscriptions',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    plan: text('plan'),
    category: text('category').notNull().default('Software'),
    status: text('status', { enum: ['active', 'trial', 'paused', 'cancelled'] })
      .notNull()
      .default('active'),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('USD'),
    billingCycle: text('billing_cycle', {
      enum: ['weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'yearly', 'custom'],
    })
      .notNull()
      .default('monthly'),
    cycleDays: integer('cycle_days'),
    splitCount: integer('split_count').notNull().default(1),
    paidBy: text('paid_by'),
    nextRenewalDate: text('next_renewal_date').notNull(), // YYYY-MM-DD
    startedDate: text('started_date'),
    trialEndsDate: text('trial_ends_date'),
    minimumTermEndDate: text('minimum_term_end_date'),
    cancellationNoticeDays: integer('cancellation_notice_days'),
    autopay: integer('autopay', { mode: 'boolean' }).notNull().default(true),
    cancelUrl: text('cancel_url'),
    websiteUrl: text('website_url'),
    iconSlug: text('icon_slug'),
    accentColor: text('accent_color'),
    customerNumber: text('customer_number'),
    contractNumber: text('contract_number'),
    notes: text('notes'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  },
  (table) => [
    index('idx_subscriptions_workspace').on(table.workspaceId),
    index('idx_subscriptions_status').on(table.status),
    index('idx_subscriptions_renewal').on(table.nextRenewalDate),
  ],
)

export const priceHistory = sqliteTable(
  'price_history',
  {
    id: text('id').primaryKey(),
    subscriptionId: text('subscription_id')
      .notNull()
      .references(() => subscriptions.id, { onDelete: 'cascade' }),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull(),
    effectiveDate: text('effective_date').notNull(), // YYYY-MM-DD
    note: text('note'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  },
  (table) => [index('idx_price_history_sub').on(table.subscriptionId)],
)

export const fxRates = sqliteTable('fx_rates', {
  currency: text('currency').primaryKey(),
  rate: real('rate').notNull(), // units per 1 USD
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export const notificationChannels = sqliteTable(
  'notification_channels',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    type: text('type', { enum: ['ntfy', 'gotify', 'pushover', 'webhook', 'email'] }).notNull(),
    name: text('name').notNull(),
    configJson: text('config_json').notNull(),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    daysBefore: integer('days_before').notNull().default(3),
    notifyTrials: integer('notify_trials', { mode: 'boolean' }).notNull().default(true),
    notifyCancelDeadlines: integer('notify_cancel_deadlines', { mode: 'boolean' })
      .notNull()
      .default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  },
  (table) => [index('idx_notifications_ws').on(table.workspaceId)],
)

export const notificationLog = sqliteTable(
  'notification_log',
  {
    id: text('id').primaryKey(),
    channelId: text('channel_id')
      .notNull()
      .references(() => notificationChannels.id, { onDelete: 'cascade' }),
    dedupeKey: text('dedupe_key').notNull().unique(),
    sentAt: integer('sent_at', { mode: 'timestamp' }).notNull(),
  },
  (table) => [index('idx_notification_log_ch').on(table.channelId)],
)

export const apiKeys = sqliteTable(
  'api_keys',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    keyPrefix: text('key_prefix').notNull(),
    keyHash: text('key_hash').notNull().unique(),
    lastUsedAt: integer('last_used_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  },
  (table) => [index('idx_api_keys_ws').on(table.workspaceId)],
)

export type WorkspaceRow = typeof workspaces.$inferSelect
export type SubscriptionRow = typeof subscriptions.$inferSelect
export type PriceHistoryRow = typeof priceHistory.$inferSelect
export type NotificationChannelRow = typeof notificationChannels.$inferSelect
export type ApiKeyRow = typeof apiKeys.$inferSelect
