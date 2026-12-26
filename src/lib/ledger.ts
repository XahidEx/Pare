import type { BillingCycle, PriceHistoryRow, SubscriptionRow } from '@/db/schema'
import { convertCents } from './currencies'

export function todayIso(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0)
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseIsoDate(iso)
  d.setDate(d.getDate() + days)
  return toIsoDate(d)
}

export function addMonthsIso(iso: string, months: number): string {
  const d = parseIsoDate(iso)
  const targetDay = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const lastDayOfTargetMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(targetDay, lastDayOfTargetMonth))
  return toIsoDate(d)
}

export function advanceRenewalDate(
  iso: string,
  cycle: BillingCycle,
  cycleDays?: number | null,
): string {
  switch (cycle) {
    case 'weekly':
      return addDaysIso(iso, 7)
    case 'biweekly':
      return addDaysIso(iso, 14)
    case 'monthly':
      return addMonthsIso(iso, 1)
    case 'quarterly':
      return addMonthsIso(iso, 3)
    case 'semiannual':
      return addMonthsIso(iso, 6)
    case 'yearly':
      return addMonthsIso(iso, 12)
    case 'custom':
      return addDaysIso(iso, Math.max(1, cycleDays ?? 30))
  }
}

export function daysUntil(targetIso: string, baseIso = todayIso()): number {
  const a = parseIsoDate(baseIso).getTime()
  const b = parseIsoDate(targetIso).getTime()
  return Math.round((b - a) / 86_400_000)
}

export function formatCycleLabel(cycle: BillingCycle, cycleDays?: number | null): string {
  switch (cycle) {
    case 'weekly':
      return 'Weekly'
    case 'biweekly':
      return 'Every 2 wks'
    case 'monthly':
      return 'Monthly'
    case 'quarterly':
      return 'Quarterly'
    case 'semiannual':
      return 'Every 6 mos'
    case 'yearly':
      return 'Yearly'
    case 'custom':
      return `Every ${cycleDays ?? 30}d`
  }
}

export function formatShortCycle(cycle: BillingCycle, cycleDays?: number | null): string {
  switch (cycle) {
    case 'weekly':
      return '/wk'
    case 'biweekly':
      return '/2wk'
    case 'monthly':
      return '/mo'
    case 'quarterly':
      return '/qtr'
    case 'semiannual':
      return '/6mo'
    case 'yearly':
      return '/yr'
    case 'custom':
      return `/${cycleDays ?? 30}d`
  }
}

export function formatDateDisplay(iso: string | null | undefined, pattern = 'MMM d, yyyy'): string {
  if (!iso) return '—'
  const d = parseIsoDate(iso)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')

  switch (pattern) {
    case 'dd/MM/yyyy':
      return `${day}/${m}/${y}`
    case 'MM/dd/yyyy':
      return `${m}/${day}/${y}`
    case 'yyyy-MM-dd':
      return `${y}-${m}-${day}`
    case 'dd.MM.yyyy':
      return `${day}.${m}.${y}`
    default: {
      const monthName = d.toLocaleString('en-US', { month: 'short' })
      return `${monthName} ${d.getDate()}, ${y}`
    }
  }
}

export function effectiveShareCents(sub: Pick<SubscriptionRow, 'amountCents' | 'splitCount'>): number {
  const split = Math.max(1, sub.splitCount || 1)
  return Math.round(sub.amountCents / split)
}

export function monthlyMultiplier(cycle: BillingCycle, cycleDays?: number | null): number {
  switch (cycle) {
    case 'weekly':
      return 52 / 12
    case 'biweekly':
      return 26 / 12
    case 'monthly':
      return 1
    case 'quarterly':
      return 1 / 3
    case 'semiannual':
      return 1 / 6
    case 'yearly':
      return 1 / 12
    case 'custom':
      return 30.4375 / Math.max(1, cycleDays ?? 30)
  }
}

export function monthlyEquivalentCents(
  sub: Pick<SubscriptionRow, 'amountCents' | 'splitCount' | 'currency' | 'billingCycle' | 'cycleDays'>,
  displayCurrency: string,
  fxRates: Record<string, number>,
): number {
  const share = effectiveShareCents(sub)
  const converted = convertCents(share, sub.currency, displayCurrency, fxRates)
  return Math.round(converted * monthlyMultiplier(sub.billingCycle, sub.cycleDays))
}

export function isSinkingFundCandidate(
  sub: Pick<SubscriptionRow, 'billingCycle' | 'cycleDays'>,
): boolean {
  if (
    sub.billingCycle === 'quarterly' ||
    sub.billingCycle === 'semiannual' ||
    sub.billingCycle === 'yearly'
  ) {
    return true
  }
  if (sub.billingCycle === 'custom' && (sub.cycleDays ?? 30) >= 60) {
    return true
  }
  return false
}

export function getCancelNoticeDeadline(
  sub: Pick<SubscriptionRow, 'nextRenewalDate' | 'minimumTermEndDate' | 'cancellationNoticeDays'>,
): string | null {
  if (!sub.cancellationNoticeDays || sub.cancellationNoticeDays <= 0) return null
  const anchor = sub.minimumTermEndDate || sub.nextRenewalDate
  return addDaysIso(anchor, -sub.cancellationNoticeDays)
}

export interface PriceDelta {
  previousAmountCents: number
  currentAmountCents: number
  percentChange: number
  effectiveDate: string
  historyCount: number
}

export function computePriceDelta(history: PriceHistoryRow[]): PriceDelta | null {
  if (history.length < 2) return null
  const sorted = [...history].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))
  const prev = sorted[sorted.length - 2]
  const curr = sorted[sorted.length - 1]
  if (prev.amountCents <= 0 || prev.amountCents === curr.amountCents) return null
  const pct = Math.round(((curr.amountCents - prev.amountCents) / prev.amountCents) * 100)
  return {
    previousAmountCents: prev.amountCents,
    currentAmountCents: curr.amountCents,
    percentChange: pct,
    effectiveDate: curr.effectiveDate,
    historyCount: sorted.length,
  }
}

export interface ForecastMonthEvent {
  subscriptionId: string
  name: string
  date: string
  amountCents: number
  originalAmountCents: number
  originalCurrency: string
  billingCycle: BillingCycle
  isAnnualOrInfrequent: boolean
}

export interface ForecastMonth {
  monthKey: string // YYYY-MM
  label: string // e.g. "Jan"
  fullLabel: string // e.g. "Jan 2027"
  totalCents: number
  isSpike: boolean
  deltaVsAverageCents: number
  events: ForecastMonthEvent[]
}

export function buildMonthlyForecast(
  subs: SubscriptionRow[],
  displayCurrency: string,
  fxRates: Record<string, number>,
  months = 12,
  baseDate = new Date(),
): ForecastMonth[] {
  const startYear = baseDate.getFullYear()
  const startMonth = baseDate.getMonth()
  const windowStart = new Date(startYear, startMonth, 1, 12, 0, 0, 0)
  const windowEnd = new Date(startYear, startMonth + months, 0, 12, 0, 0, 0)
  const windowStartIso = toIsoDate(windowStart)
  const windowEndIso = toIsoDate(windowEnd)

  const buckets = new Map<string, ForecastMonth>()
  for (let i = 0; i < months; i++) {
    const d = new Date(startYear, startMonth + i, 1, 12, 0, 0, 0)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    buckets.set(key, {
      monthKey: key,
      label: d.toLocaleString('en-US', { month: 'short' }),
      fullLabel: d.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
      totalCents: 0,
      isSpike: false,
      deltaVsAverageCents: 0,
      events: [],
    })
  }

  for (const sub of subs) {
    if (sub.status !== 'active' && sub.status !== 'trial') continue
    let cursor = sub.nextRenewalDate
    let guard = 0

    // Fast-forward stale past renewals into the forecast window
    while (cursor < windowStartIso && guard < 260) {
      cursor = advanceRenewalDate(cursor, sub.billingCycle, sub.cycleDays)
      guard++
    }

    const shareCents = effectiveShareCents(sub)
    const convertedCents = convertCents(shareCents, sub.currency, displayCurrency, fxRates)
    const infrequent = isSinkingFundCandidate(sub)

    while (cursor <= windowEndIso && guard < 320) {
      const monthKey = cursor.slice(0, 7)
      const bucket = buckets.get(monthKey)
      if (bucket) {
        bucket.totalCents += convertedCents
        bucket.events.push({
          subscriptionId: sub.id,
          name: sub.name,
          date: cursor,
          amountCents: convertedCents,
          originalAmountCents: shareCents,
          originalCurrency: sub.currency,
          billingCycle: sub.billingCycle,
          isAnnualOrInfrequent: infrequent,
        })
      }
      cursor = advanceRenewalDate(cursor, sub.billingCycle, sub.cycleDays)
      guard++
    }
  }

  const list = Array.from(buckets.values())
  const average =
    list.length > 0
      ? Math.round(list.reduce((sum, m) => sum + m.totalCents, 0) / list.length)
      : 0

  for (const m of list) {
    m.events.sort((a, b) => a.date.localeCompare(b.date))
    m.deltaVsAverageCents = m.totalCents - average
    m.isSpike = average > 0 && m.totalCents >= Math.round(average * 1.3) && m.deltaVsAverageCents >= 1500
  }

  return list
}

export interface UrgentActionItem {
  kind: 'trial_ending' | 'cancel_deadline' | 'renewal_soon'
  subscriptionId: string
  name: string
  daysLeft: number
  date: string
  amountCents: number
  currency: string
  cancelUrl: string | null
}

export interface CategoryBreakdownItem {
  category: string
  monthlyCents: number
  sharePercent: number
  count: number
}

export interface LedgerSummary {
  displayCurrency: string
  monthlyCommitmentCents: number
  annualRunRateCents: number
  sinkingFundMonthlyCents: number
  dueNext7DaysCents: number
  dueNext7DaysCount: number
  dueNext30DaysCents: number
  dueNext30DaysCount: number
  counts: {
    total: number
    active: number
    trial: number
    paused: number
    cancelled: number
  }
  categories: CategoryBreakdownItem[]
  forecast: ForecastMonth[]
  urgentActions: UrgentActionItem[]
  whatIfSavingsMonthlyCents: number
  whatIfSavingsAnnualCents: number
}

export function computeLedgerSummary(
  subs: SubscriptionRow[],
  displayCurrency: string,
  fxRates: Record<string, number>,
  excludedIds: Set<string> = new Set(),
  baseDate = new Date(),
): LedgerSummary {
  const today = todayIso(baseDate)
  const counts = { total: subs.length, active: 0, trial: 0, paused: 0, cancelled: 0 }

  let monthlyCommitmentCents = 0
  let sinkingFundMonthlyCents = 0
  let dueNext7DaysCents = 0
  let dueNext7DaysCount = 0
  let dueNext30DaysCents = 0
  let dueNext30DaysCount = 0
  let whatIfSavingsMonthlyCents = 0

  const categoryTotals = new Map<string, { cents: number; count: number }>()
  const urgentActions: UrgentActionItem[] = []
  const includedActiveSubs: SubscriptionRow[] = []

  for (const sub of subs) {
    counts[sub.status]++

    const isBillable = sub.status === 'active' || sub.status === 'trial'
    const monthlyCents = monthlyEquivalentCents(sub, displayCurrency, fxRates)

    if (isBillable && excludedIds.has(sub.id)) {
      whatIfSavingsMonthlyCents += monthlyCents
      continue
    }

    if (isBillable) {
      includedActiveSubs.push(sub)
      monthlyCommitmentCents += monthlyCents

      if (isSinkingFundCandidate(sub)) {
        sinkingFundMonthlyCents += monthlyCents
      }

      const cat = categoryTotals.get(sub.category) ?? { cents: 0, count: 0 }
      cat.cents += monthlyCents
      cat.count += 1
      categoryTotals.set(sub.category, cat)

      const renewalDiff = daysUntil(sub.nextRenewalDate, today)
      const shareConverted = convertCents(
        effectiveShareCents(sub),
        sub.currency,
        displayCurrency,
        fxRates,
      )

      if (renewalDiff >= 0 && renewalDiff <= 7) {
        dueNext7DaysCents += shareConverted
        dueNext7DaysCount += 1
      }
      if (renewalDiff >= 0 && renewalDiff <= 30) {
        dueNext30DaysCents += shareConverted
        dueNext30DaysCount += 1
      }

      if (sub.status === 'trial' && sub.trialEndsDate) {
        const trialDays = daysUntil(sub.trialEndsDate, today)
        if (trialDays >= -1 && trialDays <= 14) {
          urgentActions.push({
            kind: 'trial_ending',
            subscriptionId: sub.id,
            name: sub.name,
            daysLeft: trialDays,
            date: sub.trialEndsDate,
            amountCents: effectiveShareCents(sub),
            currency: sub.currency,
            cancelUrl: sub.cancelUrl,
          })
        }
      }

      const deadline = getCancelNoticeDeadline(sub)
      if (deadline) {
        const dlDays = daysUntil(deadline, today)
        if (dlDays >= 0 && dlDays <= 21) {
          urgentActions.push({
            kind: 'cancel_deadline',
            subscriptionId: sub.id,
            name: sub.name,
            daysLeft: dlDays,
            date: deadline,
            amountCents: effectiveShareCents(sub),
            currency: sub.currency,
            cancelUrl: sub.cancelUrl,
          })
        }
      }
    }
  }

  urgentActions.sort((a, b) => a.daysLeft - b.daysLeft)

  const categories: CategoryBreakdownItem[] = Array.from(categoryTotals.entries())
    .map(([category, info]) => ({
      category,
      monthlyCents: info.cents,
      sharePercent:
        monthlyCommitmentCents > 0
          ? Math.round((info.cents / monthlyCommitmentCents) * 1000) / 10
          : 0,
      count: info.count,
    }))
    .sort((a, b) => b.monthlyCents - a.monthlyCents)

  const forecast = buildMonthlyForecast(
    includedActiveSubs,
    displayCurrency,
    fxRates,
    12,
    baseDate,
  )

  return {
    displayCurrency,
    monthlyCommitmentCents,
    annualRunRateCents: monthlyCommitmentCents * 12,
    sinkingFundMonthlyCents,
    dueNext7DaysCents,
    dueNext7DaysCount,
    dueNext30DaysCents,
    dueNext30DaysCount,
    counts,
    categories,
    forecast,
    urgentActions,
    whatIfSavingsMonthlyCents,
    whatIfSavingsAnnualCents: whatIfSavingsMonthlyCents * 12,
  }
}
