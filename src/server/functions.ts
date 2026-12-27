import crypto from 'node:crypto'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { db, ensureDatabase } from '@/db'
import {
  apiKeys,
  notificationChannels,
  priceHistory,
  subscriptions,
  workspaces,
  type PriceHistoryRow,
  type SubscriptionRow,
} from '@/db/schema'
import { auth, generateToken, hashApiKey, isLocalMode, isPublicSiteEnabled } from '@/lib/auth'
import { todayIso } from '@/lib/ledger'
import {
  createWorkspaceForUser,
  getUserCount,
  resolveAuthFromHeaders,
} from './context'
import { getFxRatesMap, syncFxRatesFromFrankfurter } from './fx'
import { dispatchNotification } from './notifications'
import { seedSampleSubscriptions } from './seed'

const billingCycleSchema = z.enum([
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'semiannual',
  'yearly',
  'custom',
])

const statusSchema = z.enum(['active', 'trial', 'paused', 'cancelled'])

export const subscriptionInputSchema = z.object({
  workspaceId: z.string().min(1),
  name: z.string().trim().min(1, 'Name is required').max(120),
  plan: z.string().trim().max(120).nullable().optional(),
  category: z.string().trim().min(1).max(60).default('Software'),
  status: statusSchema.default('active'),
  amountCents: z.number().int().min(0).max(100_000_000),
  currency: z.string().trim().length(3).toUpperCase().default('USD'),
  billingCycle: billingCycleSchema.default('monthly'),
  cycleDays: z.number().int().min(1).max(1095).nullable().optional(),
  splitCount: z.number().int().min(1).max(20).default(1),
  paidBy: z.string().trim().max(60).nullable().optional(),
  nextRenewalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  trialEndsDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  minimumTermEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  cancellationNoticeDays: z.number().int().min(0).max(365).nullable().optional(),
  autopay: z.boolean().default(true),
  cancelUrl: z.string().trim().max(400).nullable().optional(),
  websiteUrl: z.string().trim().max(400).nullable().optional(),
  iconSlug: z.string().trim().max(60).nullable().optional(),
  accentColor: z.string().trim().max(24).nullable().optional(),
  customerNumber: z.string().trim().max(80).nullable().optional(),
  contractNumber: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  priceChangeNote: z.string().trim().max(200).nullable().optional(),
})

async function requireAuth(workspaceId?: string | null) {
  const headers = getRequestHeaders()
  const ctx = await resolveAuthFromHeaders(headers, workspaceId)
  if (!ctx) {
    throw new Error('UNAUTHENTICATED')
  }
  return ctx
}

function resolveOriginFromHeaders(headers: Headers): string {
  const proto = headers.get('x-forwarded-proto') || 'http'
  const host = headers.get('x-forwarded-host') || headers.get('host')
  return (
    process.env.PARE_URL?.trim().replace(/\/+$/, '') ||
    (host ? `${proto}://${host}` : 'http://localhost:3000')
  )
}

export const getPublicSiteStatusFn = createServerFn({ method: 'GET' }).handler(async () => {
  const headers = getRequestHeaders()
  return {
    publicSite: isPublicSiteEnabled(),
    appOrigin: resolveOriginFromHeaders(headers),
    serverToday: todayIso(),
  }
})

export const getAppBootstrapFn = createServerFn({ method: 'GET' })
  .validator(z.object({ workspaceId: z.string().optional() }).optional())
  .handler(async ({ data }) => {
    await ensureDatabase()
    const headers = getRequestHeaders()
    const localMode = isLocalMode()
    const publicSite = isPublicSiteEnabled()
    const appOrigin = resolveOriginFromHeaders(headers)
    const serverToday = todayIso()
    const userCount = await getUserCount()

    if (!localMode && userCount === 0) {
      return {
        state: 'needs_setup' as const,
        localMode,
        publicSite,
        appOrigin,
        serverToday,
      }
    }

    const cookieHeader = headers.get('cookie') || ''
    const cookieWsMatch = cookieHeader.match(/(?:^|;\s*)pare_ws=([^;]+)/)
    const workspaceId = data?.workspaceId || (cookieWsMatch ? decodeURIComponent(cookieWsMatch[1]) : undefined)

    const ctx = await resolveAuthFromHeaders(headers, workspaceId)
    if (!ctx) {
      return {
        state: 'unauthenticated' as const,
        localMode,
        publicSite,
        appOrigin,
        serverToday,
      }
    }

    const wsId = ctx.activeWorkspace.id
    const subs = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.workspaceId, wsId))
      .orderBy(subscriptions.nextRenewalDate)

    const subIds = subs.map((s) => s.id)
    const historyRows =
      subIds.length > 0
        ? await db
            .select()
            .from(priceHistory)
            .where(inArray(priceHistory.subscriptionId, subIds))
            .orderBy(desc(priceHistory.effectiveDate))
        : []

    const historyBySubId: Record<string, PriceHistoryRow[]> = {}
    for (const h of historyRows) {
      if (!historyBySubId[h.subscriptionId]) historyBySubId[h.subscriptionId] = []
      historyBySubId[h.subscriptionId].push(h)
    }

    const [fx, channels, keys] = await Promise.all([
      getFxRatesMap(),
      db
        .select()
        .from(notificationChannels)
        .where(eq(notificationChannels.workspaceId, wsId))
        .orderBy(desc(notificationChannels.createdAt)),
      db
        .select({
          id: apiKeys.id,
          name: apiKeys.name,
          keyPrefix: apiKeys.keyPrefix,
          lastUsedAt: apiKeys.lastUsedAt,
          createdAt: apiKeys.createdAt,
        })
        .from(apiKeys)
        .where(eq(apiKeys.workspaceId, wsId))
        .orderBy(desc(apiKeys.createdAt)),
    ])

    return {
      state: 'ready' as const,
      localMode: ctx.localMode,
      publicSite,
      appOrigin,
      serverToday,
      user: ctx.user,
      workspaces: ctx.workspaces,
      activeWorkspace: ctx.activeWorkspace,
      subscriptions: subs,
      historyBySubId,
      fxRates: fx.rates,
      fxUpdatedAt: fx.updatedAt,
      notificationChannels: channels,
      apiKeys: keys,
    }
  })

export const completeInitialSetupFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      name: z.string().trim().min(1, 'Name is required').max(80),
      email: z.string().trim().email('Valid email required'),
      password: z.string().min(8, 'Password must be at least 8 characters'),
      defaultCurrency: z.string().length(3).default('USD'),
      seedDemo: z.boolean().default(true),
    }),
  )
  .handler(async ({ data }) => {
    await ensureDatabase()
    const count = await getUserCount()
    if (count > 0) {
      throw new Error('Pare is already initialized. Please sign in.')
    }

    const headers = getRequestHeaders()
    const created = await auth.api.signUpEmail({
      headers,
      body: {
        name: data.name,
        email: data.email,
        password: data.password,
      },
    })

    if (!created?.user) {
      throw new Error('Failed to create admin account')
    }

    const personal = await createWorkspaceForUser({
      userId: created.user.id,
      name: 'Personal',
      type: 'personal',
      defaultCurrency: data.defaultCurrency,
    })

    await createWorkspaceForUser({
      userId: created.user.id,
      name: 'Household',
      type: 'household',
      defaultCurrency: data.defaultCurrency,
    })

    if (data.seedDemo) {
      await seedSampleSubscriptions(personal.id)
    }

    return { ok: true, workspaceId: personal.id }
  })

export const createSubscriptionFn = createServerFn({ method: 'POST' })
  .validator(subscriptionInputSchema)
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    const now = new Date()
    const id = `sub_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`

    const record: SubscriptionRow = {
      id,
      workspaceId: ctx.activeWorkspace.id,
      name: data.name,
      plan: data.plan || null,
      category: data.category,
      status: data.status,
      amountCents: data.amountCents,
      currency: data.currency,
      billingCycle: data.billingCycle,
      cycleDays: data.billingCycle === 'custom' ? data.cycleDays || 30 : null,
      splitCount: data.splitCount,
      paidBy: data.paidBy || null,
      nextRenewalDate: data.nextRenewalDate,
      startedDate: data.startedDate || todayIso(),
      trialEndsDate: data.trialEndsDate || null,
      minimumTermEndDate: data.minimumTermEndDate || null,
      cancellationNoticeDays: data.cancellationNoticeDays ?? null,
      autopay: data.autopay,
      cancelUrl: data.cancelUrl || null,
      websiteUrl: data.websiteUrl || null,
      iconSlug: data.iconSlug || null,
      accentColor: data.accentColor || null,
      customerNumber: data.customerNumber || null,
      contractNumber: data.contractNumber || null,
      notes: data.notes || null,
      createdAt: now,
      updatedAt: now,
    }

    await db.insert(subscriptions).values(record)
    await db.insert(priceHistory).values({
      id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      subscriptionId: id,
      amountCents: data.amountCents,
      currency: data.currency,
      effectiveDate: data.startedDate || todayIso(),
      note: 'Initial price',
      createdAt: now,
    })

    return record
  })

export const updateSubscriptionFn = createServerFn({ method: 'POST' })
  .validator(
    subscriptionInputSchema.extend({
      id: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    const existingRows = await db
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.id, data.id),
          eq(subscriptions.workspaceId, ctx.activeWorkspace.id),
        ),
      )
      .limit(1)

    if (existingRows.length === 0) {
      throw new Error('Subscription not found')
    }

    const existing = existingRows[0]
    const now = new Date()

    await db
      .update(subscriptions)
      .set({
        name: data.name,
        plan: data.plan || null,
        category: data.category,
        status: data.status,
        amountCents: data.amountCents,
        currency: data.currency,
        billingCycle: data.billingCycle,
        cycleDays: data.billingCycle === 'custom' ? data.cycleDays || 30 : null,
        splitCount: data.splitCount,
        paidBy: data.paidBy || null,
        nextRenewalDate: data.nextRenewalDate,
        startedDate: data.startedDate || existing.startedDate,
        trialEndsDate: data.trialEndsDate || null,
        minimumTermEndDate: data.minimumTermEndDate || null,
        cancellationNoticeDays: data.cancellationNoticeDays ?? null,
        autopay: data.autopay,
        cancelUrl: data.cancelUrl || null,
        websiteUrl: data.websiteUrl || null,
        iconSlug: data.iconSlug || null,
        accentColor: data.accentColor || null,
        customerNumber: data.customerNumber || null,
        contractNumber: data.contractNumber || null,
        notes: data.notes || null,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, data.id))

    // Automatically log price history when the billed price or currency changes
    if (existing.amountCents !== data.amountCents || existing.currency !== data.currency) {
      await db.insert(priceHistory).values({
        id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
        subscriptionId: data.id,
        amountCents: data.amountCents,
        currency: data.currency,
        effectiveDate: todayIso(),
        note: data.priceChangeNote || 'Price updated',
        createdAt: now,
      })
    }

    return { ok: true }
  })

export const deleteSubscriptionFn = createServerFn({ method: 'POST' })
  .validator(z.object({ workspaceId: z.string(), id: z.string() }))
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    await db
      .delete(subscriptions)
      .where(
        and(
          eq(subscriptions.id, data.id),
          eq(subscriptions.workspaceId, ctx.activeWorkspace.id),
        ),
      )
    return { ok: true }
  })

export const bulkUpdateStatusFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      workspaceId: z.string(),
      ids: z.array(z.string()).min(1),
      status: statusSchema,
    }),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    await db
      .update(subscriptions)
      .set({ status: data.status, updatedAt: new Date() })
      .where(
        and(
          eq(subscriptions.workspaceId, ctx.activeWorkspace.id),
          inArray(subscriptions.id, data.ids),
        ),
      )
    return { ok: true, count: data.ids.length }
  })

export const importSubscriptionsBatchFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      workspaceId: z.string(),
      sourceLabel: z.string().max(80).optional(),
      items: z
        .array(
          z.object({
            name: z.string().min(1),
            plan: z.string().nullable().optional(),
            category: z.string().default('Software'),
            status: statusSchema.default('active'),
            amountCents: z.number().int().min(0),
            currency: z.string().length(3).default('USD'),
            billingCycle: billingCycleSchema.default('monthly'),
            cycleDays: z.number().int().min(1).max(1095).nullable().optional(),
            splitCount: z.number().int().min(1).max(20).default(1),
            nextRenewalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            startedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
            trialEndsDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
            minimumTermEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
            cancellationNoticeDays: z.number().int().min(0).max(365).nullable().optional(),
            autopay: z.boolean().default(true),
            cancelUrl: z.string().nullable().optional(),
            websiteUrl: z.string().nullable().optional(),
            accentColor: z.string().nullable().optional(),
            iconSlug: z.string().nullable().optional(),
            customerNumber: z.string().nullable().optional(),
            contractNumber: z.string().nullable().optional(),
            notes: z.string().nullable().optional(),
          }),
        )
        .min(1),
    }),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    const now = new Date()
    const today = todayIso()
    const historyNote = data.sourceLabel || 'Imported'

    for (const item of data.items) {
      const id = `sub_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`
      const effectiveStart = item.startedDate || today
      await db.insert(subscriptions).values({
        id,
        workspaceId: ctx.activeWorkspace.id,
        name: item.name,
        plan: item.plan || null,
        category: item.category,
        status: item.status,
        amountCents: item.amountCents,
        currency: item.currency,
        billingCycle: item.billingCycle,
        cycleDays: item.billingCycle === 'custom' ? item.cycleDays || 30 : null,
        splitCount: item.splitCount,
        paidBy: item.splitCount > 1 ? 'Shared' : null,
        nextRenewalDate: item.nextRenewalDate,
        startedDate: effectiveStart,
        trialEndsDate: item.trialEndsDate || null,
        minimumTermEndDate: item.minimumTermEndDate || null,
        cancellationNoticeDays: item.cancellationNoticeDays ?? null,
        autopay: item.autopay,
        cancelUrl: item.cancelUrl || null,
        websiteUrl: item.websiteUrl || null,
        iconSlug: item.iconSlug || null,
        accentColor: item.accentColor || null,
        customerNumber: item.customerNumber || null,
        contractNumber: item.contractNumber || null,
        notes: item.notes ?? null,
        createdAt: now,
        updatedAt: now,
      })

      await db.insert(priceHistory).values({
        id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
        subscriptionId: id,
        amountCents: item.amountCents,
        currency: item.currency,
        effectiveDate: effectiveStart,
        note: historyNote,
        createdAt: now,
      })
    }

    return { ok: true, importedCount: data.items.length }
  })

export const createWorkspaceFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      name: z.string().trim().min(1).max(60),
      type: z.enum(['personal', 'household']).default('household'),
      defaultCurrency: z.string().length(3).default('USD'),
    }),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuth()
    const ws = await createWorkspaceForUser({
      userId: ctx.user.id,
      name: data.name,
      type: data.type,
      defaultCurrency: data.defaultCurrency,
    })
    return ws
  })

export const updateWorkspaceSettingsFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      workspaceId: z.string(),
      name: z.string().trim().min(1).max(60),
      defaultCurrency: z.string().length(3),
      dateFormat: z.enum(['MMM d, yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd', 'dd.MM.yyyy']),
    }),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    await db
      .update(workspaces)
      .set({
        name: data.name,
        defaultCurrency: data.defaultCurrency,
        dateFormat: data.dateFormat,
      })
      .where(eq(workspaces.id, ctx.activeWorkspace.id))
    return { ok: true }
  })

export const syncFxRatesFn = createServerFn({ method: 'POST' }).handler(async () => {
  await requireAuth()
  return await syncFxRatesFromFrankfurter()
})

export const createNotificationChannelFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      workspaceId: z.string(),
      type: z.enum(['ntfy', 'gotify', 'pushover', 'webhook', 'email']),
      name: z.string().trim().min(1).max(80),
      config: z.record(z.string(), z.string()),
      daysBefore: z.number().int().min(0).max(30).default(3),
      notifyTrials: z.boolean().default(true),
      notifyCancelDeadlines: z.boolean().default(true),
    }),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    const id = `ch_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
    await db.insert(notificationChannels).values({
      id,
      workspaceId: ctx.activeWorkspace.id,
      type: data.type,
      name: data.name,
      configJson: JSON.stringify(data.config),
      enabled: true,
      daysBefore: data.daysBefore,
      notifyTrials: data.notifyTrials,
      notifyCancelDeadlines: data.notifyCancelDeadlines,
      createdAt: new Date(),
    })
    return { ok: true, id }
  })

export const deleteNotificationChannelFn = createServerFn({ method: 'POST' })
  .validator(z.object({ workspaceId: z.string(), id: z.string() }))
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    await db
      .delete(notificationChannels)
      .where(
        and(
          eq(notificationChannels.id, data.id),
          eq(notificationChannels.workspaceId, ctx.activeWorkspace.id),
        ),
      )
    return { ok: true }
  })

export const testNotificationChannelFn = createServerFn({ method: 'POST' })
  .validator(z.object({ workspaceId: z.string(), id: z.string() }))
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    const rows = await db
      .select()
      .from(notificationChannels)
      .where(
        and(
          eq(notificationChannels.id, data.id),
          eq(notificationChannels.workspaceId, ctx.activeWorkspace.id),
        ),
      )
      .limit(1)
    if (rows.length === 0) throw new Error('Channel not found')
    return await dispatchNotification(
      rows[0],
      'Pare test notification',
      `Your ${rows[0].name} channel is connected and ready for renewal reminders.`,
    )
  })

export const createApiKeyFn = createServerFn({ method: 'POST' })
  .validator(z.object({ workspaceId: z.string(), name: z.string().trim().min(1).max(60) }))
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    const rawKey = generateToken('pare_', 20)
    const id = `key_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`

    await db.insert(apiKeys).values({
      id,
      workspaceId: ctx.activeWorkspace.id,
      userId: ctx.user.id,
      name: data.name,
      keyPrefix: rawKey.slice(0, 12),
      keyHash: hashApiKey(rawKey),
      lastUsedAt: null,
      createdAt: new Date(),
    })

    return { id, rawKey, keyPrefix: rawKey.slice(0, 12) }
  })

export const deleteApiKeyFn = createServerFn({ method: 'POST' })
  .validator(z.object({ workspaceId: z.string(), id: z.string() }))
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    await db
      .delete(apiKeys)
      .where(and(eq(apiKeys.id, data.id), eq(apiKeys.workspaceId, ctx.activeWorkspace.id)))
    return { ok: true }
  })

export const seedDemoDataFn = createServerFn({ method: 'POST' })
  .validator(z.object({ workspaceId: z.string() }))
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    const count = await seedSampleSubscriptions(ctx.activeWorkspace.id)
    return { ok: true, count }
  })

export const clearWorkspaceSubscriptionsFn = createServerFn({ method: 'POST' })
  .validator(z.object({ workspaceId: z.string() }))
  .handler(async ({ data }) => {
    const ctx = await requireAuth(data.workspaceId)
    await db
      .delete(subscriptions)
      .where(eq(subscriptions.workspaceId, ctx.activeWorkspace.id))
    return { ok: true }
  })
