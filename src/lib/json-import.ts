import type { BillingCycle, SubscriptionStatus } from '@/db/schema'
import { matchCatalogService } from './catalog'
import { addDaysIso, todayIso } from './ledger'

export interface ImportedJsonSubscription {
  id: string
  name: string
  plan: string | null
  category: string
  status: SubscriptionStatus
  amountCents: number
  currency: string
  billingCycle: BillingCycle
  cycleDays: number | null
  splitCount: number
  nextRenewalDate: string
  startedDate: string | null
  trialEndsDate: string | null
  minimumTermEndDate: string | null
  cancellationNoticeDays: number | null
  autopay: boolean
  cancelUrl: string | null
  websiteUrl: string | null
  iconSlug: string | null
  accentColor: string | null
  customerNumber: string | null
  contractNumber: string | null
  notes: string | null
  sourceFormat: 'subtrackr' | 'pare' | 'generic'
}

const CATEGORY_NORMALIZATION: Record<string, string> = {
  ai: 'AI & Dev',
  'cloud storage': 'Cloud & Domains',
  cloud: 'Cloud & Domains',
  domains: 'Cloud & Domains',
  health: 'Health & Fitness',
  fitness: 'Health & Fitness',
  entertainment: 'Entertainment',
  productivity: 'Productivity',
  software: 'Software',
  news: 'News & Reading',
  reading: 'News & Reading',
  utilities: 'Utilities & Finance',
  finance: 'Utilities & Finance',
}

function normalizeCategory(raw: string | undefined | null, catalogCategory?: string): string {
  const cleaned = raw?.trim()
  if (!cleaned) return catalogCategory ?? 'Software'
  const mapped = CATEGORY_NORMALIZATION[cleaned.toLowerCase()]
  return mapped ?? cleaned
}

function sliceIsoDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/)
  return match ? match[1] : null
}

function mapSchedule(
  rawSchedule: unknown,
  rawInterval: unknown,
): { billingCycle: BillingCycle; cycleDays: number | null } {
  const interval = Math.max(1, Math.round(Number(rawInterval) || 1))
  const s = String(rawSchedule || 'monthly')
    .trim()
    .toLowerCase()

  if (s === 'weekly' || s === 'week') {
    if (interval === 1) return { billingCycle: 'weekly', cycleDays: null }
    if (interval === 2) return { billingCycle: 'biweekly', cycleDays: null }
    return { billingCycle: 'custom', cycleDays: interval * 7 }
  }
  if (s === 'biweekly' || s === 'bi-weekly' || s === 'fortnightly') {
    return { billingCycle: 'biweekly', cycleDays: null }
  }
  if (s === 'monthly' || s === 'month') {
    if (interval === 1) return { billingCycle: 'monthly', cycleDays: null }
    if (interval === 3) return { billingCycle: 'quarterly', cycleDays: null }
    if (interval === 6) return { billingCycle: 'semiannual', cycleDays: null }
    if (interval === 12) return { billingCycle: 'yearly', cycleDays: null }
    return { billingCycle: 'custom', cycleDays: interval * 30 }
  }
  if (s === 'quarterly' || s === 'quarter') {
    return interval === 1
      ? { billingCycle: 'quarterly', cycleDays: null }
      : { billingCycle: 'custom', cycleDays: interval * 90 }
  }
  if (s === 'semiannual' || s === 'semi-annual' || s === 'semiannually' || s === 'biannual') {
    return { billingCycle: 'semiannual', cycleDays: null }
  }
  if (s === 'annual' || s === 'annually' || s === 'yearly' || s === 'year') {
    return interval === 1
      ? { billingCycle: 'yearly', cycleDays: null }
      : { billingCycle: 'custom', cycleDays: interval * 365 }
  }
  if (s === 'daily' || s === 'day') {
    return { billingCycle: 'custom', cycleDays: interval }
  }

  return { billingCycle: 'monthly', cycleDays: null }
}

function mapStatus(raw: unknown): SubscriptionStatus {
  const s = String(raw || 'active')
    .trim()
    .toLowerCase()
  if (s === 'trial' || s === 'trialing') return 'trial'
  if (s === 'paused' || s === 'on_hold' || s === 'hold') return 'paused'
  if (s === 'cancelled' || s === 'canceled' || s === 'inactive' || s === 'expired') {
    return 'cancelled'
  }
  return 'active'
}

export function parseSubscriptionJsonExport(
  text: string,
  defaultCurrency = 'USD',
): { source: 'subtrackr' | 'pare' | 'generic'; items: ImportedJsonSubscription[] } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Could not parse JSON. Make sure you pasted or uploaded the complete file.')
  }

  const root = parsed as Record<string, unknown>
  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(root?.subscriptions)
      ? (root.subscriptions as unknown[])
      : []

  if (list.length === 0) {
    throw new Error('No subscriptions found in this JSON file.')
  }

  const looksLikeSubtrackr =
    typeof root?.exported_at === 'string' ||
    list.some((item) => {
      const r = item as Record<string, unknown>
      return 'schedule' in r || 'original_currency' in r || 'renewal_date' in r
    })

  const looksLikePare =
    !looksLikeSubtrackr &&
    (typeof root?.exportedAt === 'string' ||
      list.some((item) => {
        const r = item as Record<string, unknown>
        return 'amountCents' in r || 'nextRenewalDate' in r
      }))

  const source: 'subtrackr' | 'pare' | 'generic' = looksLikeSubtrackr
    ? 'subtrackr'
    : looksLikePare
      ? 'pare'
      : 'generic'

  const fallbackRenewal = addDaysIso(todayIso(), 14)
  const items: ImportedJsonSubscription[] = []

  list.forEach((entry, idx) => {
    const r = entry as Record<string, unknown>
    const name = String(r.name || '').trim()
    if (!name) return

    const catalog = matchCatalogService(name)

    if (source === 'pare') {
      const amountCents =
        typeof r.amountCents === 'number'
          ? Math.max(0, Math.round(r.amountCents))
          : Math.max(0, Math.round(Number(r.cost || r.amount || 0) * 100))

      items.push({
        id: `json_${idx}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name,
        plan: typeof r.plan === 'string' && r.plan.trim() ? r.plan.trim() : null,
        category: normalizeCategory(
          typeof r.category === 'string' ? r.category : undefined,
          catalog?.category,
        ),
        status: mapStatus(r.status),
        amountCents,
        currency: String(r.currency || defaultCurrency).toUpperCase().slice(0, 3),
        billingCycle: (r.billingCycle as BillingCycle) || 'monthly',
        cycleDays: typeof r.cycleDays === 'number' ? r.cycleDays : null,
        splitCount: Math.max(1, Math.min(20, Number(r.splitCount) || 1)),
        nextRenewalDate: sliceIsoDate(r.nextRenewalDate) ?? fallbackRenewal,
        startedDate: sliceIsoDate(r.startedDate),
        trialEndsDate: sliceIsoDate(r.trialEndsDate),
        minimumTermEndDate: sliceIsoDate(r.minimumTermEndDate),
        cancellationNoticeDays:
          typeof r.cancellationNoticeDays === 'number' && r.cancellationNoticeDays > 0
            ? Math.round(r.cancellationNoticeDays)
            : null,
        autopay: typeof r.autopay === 'boolean' ? r.autopay : true,
        cancelUrl:
          typeof r.cancelUrl === 'string' && r.cancelUrl.trim()
            ? r.cancelUrl.trim()
            : catalog?.cancelUrl ?? null,
        websiteUrl:
          typeof r.websiteUrl === 'string' && r.websiteUrl.trim()
            ? r.websiteUrl.trim()
            : catalog?.websiteUrl ?? null,
        iconSlug: (typeof r.iconSlug === 'string' ? r.iconSlug : null) ?? catalog?.slug ?? null,
        accentColor:
          (typeof r.accentColor === 'string' ? r.accentColor : null) ??
          catalog?.accentColor ??
          null,
        customerNumber: typeof r.customerNumber === 'string' ? r.customerNumber || null : null,
        contractNumber: typeof r.contractNumber === 'string' ? r.contractNumber || null : null,
        notes: typeof r.notes === 'string' ? r.notes || null : null,
        sourceFormat: 'pare',
      })
      return
    }

    // SubTrackr (and generic JSON) mapping
    const rawCost = Number(r.cost ?? r.price ?? r.amount ?? 0)
    const amountCents = Number.isFinite(rawCost) ? Math.max(0, Math.round(rawCost * 100)) : 0
    const currency = String(r.original_currency || r.currency || defaultCurrency)
      .trim()
      .toUpperCase()
      .slice(0, 3)

    const { billingCycle, cycleDays } = mapSchedule(
      r.schedule ?? r.billing_cycle ?? r.billingCycle,
      r.schedule_interval,
    )

    const categoryObj = r.category as { name?: string } | string | null | undefined
    const rawCatName =
      typeof categoryObj === 'string' ? categoryObj : categoryObj?.name
    const category = normalizeCategory(rawCatName, catalog?.category)

    const plan = typeof r.label === 'string' && r.label.trim() ? r.label.trim() : null

    // Combine SubTrackr notes + usage + tags cleanly without losing context
    const noteParts: string[] = []
    if (typeof r.notes === 'string' && r.notes.trim()) {
      noteParts.push(r.notes.trim())
    }
    if (typeof r.usage === 'string' && r.usage.trim()) {
      noteParts.push(`Usage: ${r.usage.trim()}`)
    }
    if (Array.isArray(r.tags) && r.tags.length > 0) {
      const tagNames = r.tags
        .map((t) => (typeof t === 'string' ? t : (t as { name?: string })?.name))
        .filter((t): t is string => Boolean(t && t.trim()))
      if (tagNames.length > 0) {
        noteParts.push(`Tags: ${tagNames.join(', ')}`)
      }
    }

    const noticeDays = Number(r.cancellation_notice_days)
    const shareCount = Number(r.share_count ?? r.split_count ?? 1)
    const websiteUrl =
      typeof r.url === 'string' && r.url.trim()
        ? r.url.trim()
        : catalog?.websiteUrl ?? null

    items.push({
      id: `json_${idx}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      plan,
      category,
      status: mapStatus(r.status),
      amountCents,
      currency: currency.length === 3 ? currency : defaultCurrency,
      billingCycle,
      cycleDays,
      splitCount: Number.isFinite(shareCount) ? Math.max(1, Math.min(20, Math.round(shareCount))) : 1,
      nextRenewalDate:
        sliceIsoDate(r.renewal_date ?? r.next_renewal_date ?? r.nextRenewalDate) ??
        fallbackRenewal,
      startedDate: sliceIsoDate(r.start_date ?? r.started_date),
      trialEndsDate: sliceIsoDate(r.trial_ends_date),
      minimumTermEndDate: sliceIsoDate(r.minimum_term_end ?? r.minimum_term_end_date),
      cancellationNoticeDays: Number.isFinite(noticeDays) && noticeDays > 0 ? Math.round(noticeDays) : null,
      autopay: typeof r.autopay === 'boolean' ? r.autopay : true,
      cancelUrl:
        typeof r.cancel_url === 'string' && r.cancel_url.trim()
          ? r.cancel_url.trim()
          : catalog?.cancelUrl ?? null,
      websiteUrl,
      iconSlug: catalog?.slug ?? null,
      accentColor: catalog?.accentColor ?? null,
      customerNumber:
        typeof r.customer_number === 'string' && r.customer_number.trim()
          ? r.customer_number.trim()
          : null,
      contractNumber:
        typeof r.contract_number === 'string' && r.contract_number.trim()
          ? r.contract_number.trim()
          : null,
      notes: noteParts.length > 0 ? noteParts.join(' · ') : null,
      sourceFormat: source,
    })
  })

  if (items.length === 0) {
    throw new Error('Found a JSON list, but none of the entries had a valid subscription name.')
  }

  return { source, items }
}
