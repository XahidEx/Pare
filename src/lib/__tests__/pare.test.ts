import { describe, expect, it } from 'vitest'
import type { PriceHistoryRow, SubscriptionRow } from '@/db/schema'
import { BASELINE_FX_RATES_USD, convertCents } from '@/lib/currencies'
import {
  addMonthsIso,
  advanceRenewalDate,
  computeLedgerSummary,
  computePriceDelta,
  effectiveShareCents,
  getCancelNoticeDeadline,
} from '@/lib/ledger'
import { applyOutboxToData, type OfflineMutation } from '@/lib/offline-store'
import { parseSubscriptionJsonExport } from '@/lib/json-import'
import { parseQuickAdd } from '@/lib/quick-add'
import { SAMPLE_STATEMENT_CSV, detectRecurringFromStatement } from '@/lib/statement-parser'

function makeSub(overrides: Partial<SubscriptionRow> = {}): SubscriptionRow {
  const now = new Date('2026-12-26T12:00:00Z')
  return {
    id: 'sub_1',
    workspaceId: 'ws_1',
    name: 'Test Service',
    plan: null,
    category: 'Software',
    status: 'active',
    amountCents: 1000,
    currency: 'USD',
    billingCycle: 'monthly',
    cycleDays: null,
    splitCount: 1,
    paidBy: null,
    nextRenewalDate: '2027-01-10',
    startedDate: '2026-01-10',
    trialEndsDate: null,
    minimumTermEndDate: null,
    cancellationNoticeDays: null,
    autopay: true,
    cancelUrl: null,
    websiteUrl: null,
    iconSlug: null,
    accentColor: null,
    customerNumber: null,
    contractNumber: null,
    notes: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('ledger date & math engine', () => {
  it('clamps month-end renewals accurately across non-leap and leap years', () => {
    expect(addMonthsIso('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonthsIso('2028-01-31', 1)).toBe('2028-02-29')
    expect(advanceRenewalDate('2026-12-15', 'yearly')).toBe('2027-12-15')
    expect(advanceRenewalDate('2026-12-15', 'quarterly')).toBe('2027-03-15')
  })

  it('calculates split shares, currency conversion, sinking fund, spikes, and what-if savings', () => {
    const subs: SubscriptionRow[] = [
      makeSub({
        id: 'sub_netflix',
        name: 'Netflix',
        amountCents: 1800,
        splitCount: 2, // $9/mo share
        nextRenewalDate: '2026-12-29',
      }),
      makeSub({
        id: 'sub_annual',
        name: 'Cloud Backup',
        amountCents: 12000, // $120/yr -> $10/mo sinking fund
        billingCycle: 'yearly',
        nextRenewalDate: '2027-02-15',
      }),
      makeSub({
        id: 'sub_eur',
        name: 'Hetzner',
        amountCents: 920, // €9.20 -> $10.00 at 0.92 baseline
        currency: 'EUR',
        nextRenewalDate: '2027-01-05',
      }),
      makeSub({
        id: 'sub_paused',
        name: 'Paused Tool',
        status: 'paused',
        amountCents: 5000,
      }),
    ]

    expect(effectiveShareCents(subs[0])).toBe(900)
    expect(convertCents(920, 'EUR', 'USD', BASELINE_FX_RATES_USD)).toBe(1000)

    const baseDate = new Date(2026, 11, 26, 12, 0, 0) // Dec 26, 2026
    const summary = computeLedgerSummary(subs, 'USD', BASELINE_FX_RATES_USD, new Set(), baseDate)

    // $9 + $10 + $10 = $29/mo (paused excluded)
    expect(summary.monthlyCommitmentCents).toBe(2900)
    expect(summary.sinkingFundMonthlyCents).toBe(1000)
    expect(summary.dueNext7DaysCount).toBe(1)
    expect(summary.forecast.find((m) => m.monthKey === '2027-02')?.isSpike).toBe(true)

    // What-if excluding Netflix saves $9/mo ($108/yr)
    const whatIf = computeLedgerSummary(
      subs,
      'USD',
      BASELINE_FX_RATES_USD,
      new Set(['sub_netflix']),
      baseDate,
    )
    expect(whatIf.monthlyCommitmentCents).toBe(2000)
    expect(whatIf.whatIfSavingsMonthlyCents).toBe(900)
    expect(whatIf.whatIfSavingsAnnualCents).toBe(10800)
  })

  it('computes cancellation notice deadlines and price-hike deltas', () => {
    const sub = makeSub({
      minimumTermEndDate: '2027-03-31',
      cancellationNoticeDays: 14,
    })
    expect(getCancelNoticeDeadline(sub)).toBe('2027-03-17')

    const now = new Date()
    const history: PriceHistoryRow[] = [
      {
        id: 'ph_1',
        subscriptionId: 'sub_1',
        amountCents: 1000,
        currency: 'USD',
        effectiveDate: '2025-01-01',
        note: 'Initial',
        createdAt: now,
      },
      {
        id: 'ph_2',
        subscriptionId: 'sub_1',
        amountCents: 1200,
        currency: 'USD',
        effectiveDate: '2026-06-01',
        note: 'Hike',
        createdAt: now,
      },
    ]
    const delta = computePriceDelta(history)
    expect(delta?.percentChange).toBe(20)
    expect(delta?.previousAmountCents).toBe(1000)
  })
})

describe('natural-language quick add parser', () => {
  it('parses price, currency, cycle, splits, and trials cleanly', () => {
    const a = parseQuickAdd('Netflix 17.99/mo on the 14th', 'USD')
    expect(a.valid).toBe(true)
    expect(a.name).toBe('Netflix')
    expect(a.amountCents).toBe(1799)
    expect(a.billingCycle).toBe('monthly')
    expect(a.cancelUrl).toContain('netflix.com')

    const b = parseQuickAdd('Spotify €16.99 monthly split 2', 'USD')
    expect(b.currency).toBe('EUR')
    expect(b.splitCount).toBe(2)

    const c = parseQuickAdd('Linear 10/mo trial 14d', 'USD')
    expect(c.status).toBe('trial')
    expect(c.trialEndsDate).toBeTruthy()
  })
})

describe('local bank CSV statement recurring detector', () => {
  it('detects recurring charges and filters out one-off grocery/coffee purchases', () => {
    const { totalRows, candidates } = detectRecurringFromStatement(SAMPLE_STATEMENT_CSV, 'USD')
    expect(totalRows).toBe(20)
    const names = candidates.map((c) => c.suggestedName)
    expect(names).toContain('Netflix')
    expect(names).toContain('Spotify')
    expect(names).toContain('Hetzner Cloud')
    expect(names).toContain('1Password')
    expect(names.some((n) => /whole foods|blue bottle/i.test(n))).toBe(false)
  })
})

describe('offline outbox state projector', () => {
  it('overlays offline create, price edit, bulk cancel, and delete deterministically', () => {
    const base = [makeSub({ id: 'sub_existing', name: 'Existing', amountCents: 1000 })]
    const outbox: OfflineMutation[] = [
      {
        opId: 'op_1',
        workspaceId: 'ws_1',
        kind: 'upsert_subscription',
        clientUpdatedAt: 1_760_000_000_000,
        payload: {
          id: 'sub_offline_new',
          workspaceId: 'ws_1',
          name: 'Offline Sub',
          category: 'Software',
          status: 'active',
          amountCents: 1500,
          currency: 'USD',
          billingCycle: 'monthly',
          splitCount: 1,
          nextRenewalDate: '2027-01-20',
          autopay: true,
        },
      },
      {
        opId: 'op_2',
        workspaceId: 'ws_1',
        kind: 'upsert_subscription',
        clientUpdatedAt: 1_760_000_005_000,
        payload: {
          id: 'sub_existing',
          workspaceId: 'ws_1',
          name: 'Existing',
          category: 'Software',
          status: 'active',
          amountCents: 1200,
          currency: 'USD',
          billingCycle: 'monthly',
          splitCount: 1,
          nextRenewalDate: '2027-01-10',
          autopay: true,
          priceChangeNote: 'Offline hike',
        },
      },
      {
        opId: 'op_3',
        workspaceId: 'ws_1',
        kind: 'bulk_status',
        clientUpdatedAt: 1_760_000_010_000,
        payload: { ids: ['sub_offline_new'], status: 'cancelled' },
      },
    ]

    const res = applyOutboxToData('ws_1', base, {}, outbox)
    expect(res.subscriptions).toHaveLength(2)
    expect(res.subscriptions.find((s) => s.id === 'sub_existing')?.amountCents).toBe(1200)
    expect(res.historyBySubId.sub_existing?.[0]?.note).toBe('Offline hike')
    expect(res.subscriptions.find((s) => s.id === 'sub_offline_new')?.status).toBe('cancelled')
  })
})

describe('SubTrackr JSON migration importer', () => {
  it('losslessly maps SubTrackr JSON exports into Pare subscriptions', () => {
    const sampleSubtrackr = JSON.stringify({
      exported_at: '2026-12-26T20:19:05Z',
      subscriptions: [
        {
          id: 11,
          name: 'Grammarly',
          label: '',
          cost: 360,
          original_currency: 'USD',
          schedule: 'Annual',
          schedule_interval: 1,
          status: 'Active',
          category: { name: 'Productivity' },
          tags: [{ name: 'Writing' }],
          autopay: false,
          start_date: '2026-04-19T00:00:00Z',
          renewal_date: '2027-04-19T00:00:00Z',
          url: 'https://grammarly.com/',
          notes: '3 Seats',
          usage: 'High',
          share_count: 1,
        },
        {
          id: 10,
          name: 'Dropbox',
          cost: 12.57,
          original_currency: 'USD',
          schedule: 'Monthly',
          status: 'Active',
          category: { name: 'Cloud Storage' },
          start_date: '2026-09-28T00:00:00Z',
          renewal_date: '2026-12-28T00:00:00Z',
          url: 'https://www.dropbox.com/',
          autopay: false,
          share_count: 2,
        },
        {
          id: 12,
          name: 'Riverside',
          cost: 29,
          original_currency: 'USD',
          schedule: 'Monthly',
          status: 'Active',
          category: { name: 'Content Creation' },
          start_date: '2025-09-15T00:00:00Z',
          renewal_date: '2027-01-15T00:00:00Z',
          usage: 'Low',
        },
      ],
    })

    const res = parseSubscriptionJsonExport(sampleSubtrackr, 'USD')
    expect(res.source).toBe('subtrackr')
    expect(res.items).toHaveLength(3)

    const grammarly = res.items[0]
    expect(grammarly.amountCents).toBe(36000)
    expect(grammarly.billingCycle).toBe('yearly')
    expect(grammarly.startedDate).toBe('2026-04-19')
    expect(grammarly.nextRenewalDate).toBe('2027-04-19')
    expect(grammarly.autopay).toBe(false)
    expect(grammarly.notes).toContain('3 Seats')
    expect(grammarly.notes).toContain('Usage: High')

    const dropbox = res.items[1]
    expect(dropbox.amountCents).toBe(1257)
    expect(dropbox.category).toBe('Cloud & Domains')
    expect(dropbox.splitCount).toBe(2)
    expect(dropbox.cancelUrl).toContain('dropbox.com')

    const riverside = res.items[2]
    expect(riverside.category).toBe('Content Creation')
  })
})
