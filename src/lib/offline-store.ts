import { get, set } from 'idb-keyval'
import type {
  BillingCycle,
  NotificationChannelRow,
  PriceHistoryRow,
  SubscriptionRow,
  SubscriptionStatus,
  WorkspaceRow,
} from '@/db/schema'
import { todayIso } from './ledger'

const SNAPSHOT_KEY = 'pare:snapshot:v1'
const OUTBOX_KEY = 'pare:outbox:v1'

export interface CachedBootstrapSnapshot {
  state: 'ready'
  localMode: boolean
  appOrigin?: string
  serverToday?: string
  user: { id: string; name: string; email: string }
  workspaces: WorkspaceRow[]
  activeWorkspace: WorkspaceRow
  subscriptions: SubscriptionRow[]
  historyBySubId: Record<string, PriceHistoryRow[]>
  fxRates: Record<string, number>
  fxUpdatedAt: string | null
  notificationChannels: NotificationChannelRow[]
  apiKeys: {
    id: string
    name: string
    keyPrefix: string
    lastUsedAt: Date | null
    createdAt: Date
  }[]
  cachedAt: string
}

export interface UpsertSubscriptionPayload {
  id: string
  workspaceId: string
  name: string
  plan?: string | null
  category: string
  status: SubscriptionStatus
  amountCents: number
  currency: string
  billingCycle: BillingCycle
  cycleDays?: number | null
  splitCount: number
  paidBy?: string | null
  nextRenewalDate: string
  startedDate?: string | null
  trialEndsDate?: string | null
  minimumTermEndDate?: string | null
  cancellationNoticeDays?: number | null
  autopay: boolean
  cancelUrl?: string | null
  websiteUrl?: string | null
  iconSlug?: string | null
  accentColor?: string | null
  customerNumber?: string | null
  contractNumber?: string | null
  notes?: string | null
  priceChangeNote?: string | null
}

export type OfflineMutation =
  | {
      opId: string
      workspaceId: string
      kind: 'upsert_subscription'
      clientUpdatedAt: number
      payload: UpsertSubscriptionPayload
    }
  | {
      opId: string
      workspaceId: string
      kind: 'delete_subscription'
      clientUpdatedAt: number
      payload: { id: string }
    }
  | {
      opId: string
      workspaceId: string
      kind: 'bulk_status'
      clientUpdatedAt: number
      payload: { ids: string[]; status: SubscriptionStatus }
    }

export function generateClientId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`
  }
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  if (!(err instanceof Error)) return false
  const msg = err.message.toLowerCase()
  return (
    err.name === 'TypeError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('offline')
  )
}

export async function saveCachedSnapshot(
  snapshot: Omit<CachedBootstrapSnapshot, 'cachedAt'>,
): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    await set(SNAPSHOT_KEY, {
      ...snapshot,
      cachedAt: new Date().toISOString(),
    } satisfies CachedBootstrapSnapshot)
  } catch {
    // Private browsing or quota full — silently degrade
  }
}

export async function loadCachedSnapshot(): Promise<CachedBootstrapSnapshot | null> {
  if (typeof window === 'undefined') return null
  try {
    const data = await get<CachedBootstrapSnapshot>(SNAPSHOT_KEY)
    return data ?? null
  } catch {
    return null
  }
}

export async function loadOutbox(): Promise<OfflineMutation[]> {
  if (typeof window === 'undefined') return []
  try {
    const list = await get<OfflineMutation[]>(OUTBOX_KEY)
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export async function saveOutbox(ops: OfflineMutation[]): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    await set(OUTBOX_KEY, ops)
  } catch {
    // ignore storage quota errors
  }
}

export async function enqueueOfflineMutation(op: OfflineMutation): Promise<OfflineMutation[]> {
  const current = await loadOutbox()
  const next = [...current, op]
  await saveOutbox(next)
  return next
}

/**
 * Deterministically overlays queued offline mutations onto a subscription list
 * and price-history map so Ledger, Calendar, and Forecast stay 100% live offline.
 */
export function applyOutboxToData(
  workspaceId: string,
  baseSubs: SubscriptionRow[],
  baseHistory: Record<string, PriceHistoryRow[]>,
  outbox: OfflineMutation[],
): {
  subscriptions: SubscriptionRow[]
  historyBySubId: Record<string, PriceHistoryRow[]>
} {
  const relevant = outbox.filter((op) => op.workspaceId === workspaceId)
  if (relevant.length === 0) {
    return { subscriptions: baseSubs, historyBySubId: baseHistory }
  }

  const subMap = new Map<string, SubscriptionRow>(baseSubs.map((s) => [s.id, { ...s }]))
  const historyMap: Record<string, PriceHistoryRow[]> = {}
  for (const [k, v] of Object.entries(baseHistory)) {
    historyMap[k] = [...v]
  }

  for (const op of relevant) {
    const ts = new Date(op.clientUpdatedAt)
    if (op.kind === 'upsert_subscription') {
      const p = op.payload
      const prev = subMap.get(p.id)
      const nextRow: SubscriptionRow = {
        id: p.id,
        workspaceId: p.workspaceId,
        name: p.name,
        plan: p.plan ?? null,
        category: p.category,
        status: p.status,
        amountCents: p.amountCents,
        currency: p.currency,
        billingCycle: p.billingCycle,
        cycleDays: p.billingCycle === 'custom' ? p.cycleDays ?? 30 : null,
        splitCount: p.splitCount,
        paidBy: p.paidBy ?? null,
        nextRenewalDate: p.nextRenewalDate,
        startedDate: p.startedDate ?? prev?.startedDate ?? todayIso(ts),
        trialEndsDate: p.trialEndsDate ?? null,
        minimumTermEndDate: p.minimumTermEndDate ?? null,
        cancellationNoticeDays: p.cancellationNoticeDays ?? null,
        autopay: p.autopay,
        cancelUrl: p.cancelUrl ?? null,
        websiteUrl: p.websiteUrl ?? null,
        iconSlug: p.iconSlug ?? null,
        accentColor: p.accentColor ?? null,
        customerNumber: p.customerNumber ?? null,
        contractNumber: p.contractNumber ?? null,
        notes: p.notes ?? null,
        createdAt: prev?.createdAt ?? ts,
        updatedAt: ts,
      }
      subMap.set(p.id, nextRow)

      if (!prev || prev.amountCents !== p.amountCents || prev.currency !== p.currency) {
        const list = historyMap[p.id] ?? []
        list.unshift({
          id: `ph_offline_${op.opId}`,
          subscriptionId: p.id,
          amountCents: p.amountCents,
          currency: p.currency,
          effectiveDate: todayIso(ts),
          note: p.priceChangeNote || (prev ? 'Updated offline' : 'Added offline'),
          createdAt: ts,
        })
        historyMap[p.id] = list
      }
    } else if (op.kind === 'delete_subscription') {
      subMap.delete(op.payload.id)
      delete historyMap[op.payload.id]
    } else if (op.kind === 'bulk_status') {
      for (const id of op.payload.ids) {
        const existing = subMap.get(id)
        if (existing) {
          subMap.set(id, { ...existing, status: op.payload.status, updatedAt: ts })
        }
      }
    }
  }

  const subscriptions = Array.from(subMap.values()).sort((a, b) =>
    a.nextRenewalDate.localeCompare(b.nextRenewalDate),
  )

  return { subscriptions, historyBySubId: historyMap }
}

export async function flushOfflineOutbox(): Promise<{
  syncedCount: number
  remaining: OfflineMutation[]
  error: string | null
}> {
  const pending = await loadOutbox()
  if (pending.length === 0) {
    return { syncedCount: 0, remaining: [], error: null }
  }

  try {
    const res = await fetch('/api/v1/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ operations: pending }),
    })

    if (!res.ok) {
      return {
        syncedCount: 0,
        remaining: pending,
        error: `Sync returned HTTP ${res.status}`,
      }
    }

    const body = (await res.json()) as {
      appliedOpIds?: string[]
      skippedOpIds?: string[]
    }
    const settled = new Set([...(body.appliedOpIds ?? []), ...(body.skippedOpIds ?? [])])
    const remaining = pending.filter((op) => !settled.has(op.opId))
    await saveOutbox(remaining)

    return {
      syncedCount: pending.length - remaining.length,
      remaining,
      error: null,
    }
  } catch (err) {
    return {
      syncedCount: 0,
      remaining: pending,
      error: err instanceof Error ? err.message : 'Unable to reach server',
    }
  }
}
