import type {
  BillingCycle,
  PriceHistoryRow,
  SubscriptionRow,
  SubscriptionStatus,
  WorkspaceRow,
} from '@/db/schema'
import { addDaysIso, addMonthsIso, todayIso } from './ledger'

export interface SampleSeedItem {
  name: string
  plan?: string
  category: string
  status: SubscriptionStatus
  amountCents: number
  currency: string
  billingCycle: BillingCycle
  splitCount?: number
  nextRenewalOffsetDays?: number
  nextRenewalOffsetMonths?: number
  trialDaysLeft?: number
  cancellationNoticeDays?: number
  minimumTermDaysFromNow?: number
  cancelUrl?: string
  websiteUrl?: string
  iconSlug?: string
  accentColor?: string
  notes?: string
  history?: { amountCents: number; monthsAgo: number; note?: string }[]
}

export const SAMPLE_PERSONAL_SEED: SampleSeedItem[] = [
  {
    name: 'Netflix',
    plan: 'Standard (Ad-free)',
    category: 'Entertainment',
    status: 'active',
    amountCents: 1799,
    currency: 'USD',
    billingCycle: 'monthly',
    splitCount: 2,
    nextRenewalOffsetDays: 5,
    cancelUrl: 'https://www.netflix.com/cancelplan',
    websiteUrl: 'https://www.netflix.com',
    iconSlug: 'netflix',
    accentColor: '#B83227',
    notes: 'Shared 50/50 with partner.',
    history: [
      { amountCents: 1549, monthsAgo: 18, note: 'Initial plan' },
      { amountCents: 1799, monthsAgo: 3, note: '2026 price hike' },
    ],
  },
  {
    name: 'Spotify',
    plan: 'Duo',
    category: 'Entertainment',
    status: 'active',
    amountCents: 1699,
    currency: 'USD',
    billingCycle: 'monthly',
    splitCount: 2,
    nextRenewalOffsetDays: 11,
    cancelUrl: 'https://www.spotify.com/account/subscription/change/',
    websiteUrl: 'https://www.spotify.com',
    iconSlug: 'spotify',
    accentColor: '#1E7E46',
    history: [
      { amountCents: 1299, monthsAgo: 24, note: 'Started Duo plan' },
      { amountCents: 1499, monthsAgo: 13, note: 'Annual adjustment' },
      { amountCents: 1699, monthsAgo: 2, note: 'Second price increase' },
    ],
  },
  {
    name: 'Claude Pro',
    plan: 'Individual',
    category: 'AI & Dev',
    status: 'active',
    amountCents: 2000,
    currency: 'USD',
    billingCycle: 'monthly',
    nextRenewalOffsetDays: 3,
    cancelUrl: 'https://claude.ai/settings/billing',
    websiteUrl: 'https://claude.ai',
    iconSlug: 'claude-pro',
    accentColor: '#A85532',
  },
  {
    name: 'Hetzner Cloud',
    plan: 'CAX11 ARM VPS',
    category: 'Cloud & Domains',
    status: 'active',
    amountCents: 535,
    currency: 'EUR',
    billingCycle: 'monthly',
    nextRenewalOffsetDays: 8,
    cancelUrl: 'https://console.hetzner.cloud/',
    websiteUrl: 'https://www.hetzner.com/cloud',
    iconSlug: 'hetzner',
    accentColor: '#A62828',
    notes: 'Runs self-hosted apps (billed in EUR).',
  },
  {
    name: 'Apple iCloud+',
    plan: '2 TB Storage',
    category: 'Cloud & Domains',
    status: 'active',
    amountCents: 999,
    currency: 'USD',
    billingCycle: 'monthly',
    splitCount: 2,
    nextRenewalOffsetDays: 16,
    cancelUrl: 'https://apps.apple.com/account/subscriptions',
    websiteUrl: 'https://www.icloud.com',
    iconSlug: 'icloud-plus',
    accentColor: '#2B6CB0',
  },
  {
    name: 'Kagi Search',
    plan: 'Professional',
    category: 'Software',
    status: 'active',
    amountCents: 1000,
    currency: 'USD',
    billingCycle: 'monthly',
    nextRenewalOffsetDays: 19,
    cancelUrl: 'https://kagi.com/settings?p=billing',
    websiteUrl: 'https://kagi.com',
    iconSlug: 'kagi',
    accentColor: '#A16207',
  },
  {
    name: 'Linear',
    plan: 'Basic',
    category: 'Productivity',
    status: 'trial',
    amountCents: 1000,
    currency: 'USD',
    billingCycle: 'monthly',
    trialDaysLeft: 4,
    cancelUrl: 'https://linear.app/settings/billing',
    websiteUrl: 'https://linear.app',
    iconSlug: 'linear',
    accentColor: '#4A55A2',
    notes: 'Evaluating for personal side-projects before trial converts.',
  },
  {
    name: '1Password',
    plan: 'Families',
    category: 'Software',
    status: 'active',
    amountCents: 5988,
    currency: 'USD',
    billingCycle: 'yearly',
    nextRenewalOffsetMonths: 2,
    cancelUrl: 'https://my.1password.com/billing',
    websiteUrl: 'https://1password.com',
    iconSlug: '1password',
    accentColor: '#1E5B94',
  },
  {
    name: 'Backblaze',
    plan: 'Personal Backup',
    category: 'Cloud & Domains',
    status: 'active',
    amountCents: 9900,
    currency: 'USD',
    billingCycle: 'yearly',
    nextRenewalOffsetMonths: 2,
    cancelUrl: 'https://secure.backblaze.com/user_billing.htm',
    websiteUrl: 'https://www.backblaze.com',
    iconSlug: 'backblaze',
    accentColor: '#B2302A',
    history: [
      { amountCents: 7000, monthsAgo: 26, note: '2024 annual rate' },
      { amountCents: 9900, monthsAgo: 10, note: 'Price moved to $99/yr' },
    ],
  },
  {
    name: 'Fastmail',
    plan: 'Standard',
    category: 'Productivity',
    status: 'active',
    amountCents: 5000,
    currency: 'USD',
    billingCycle: 'yearly',
    nextRenewalOffsetMonths: 5,
    cancelUrl: 'https://app.fastmail.com/settings/billing',
    websiteUrl: 'https://www.fastmail.com',
    iconSlug: 'fastmail',
    accentColor: '#2D5986',
  },
  {
    name: 'Domain Renewals',
    plan: '3 personal .dev / .com domains',
    category: 'Cloud & Domains',
    status: 'active',
    amountCents: 4400,
    currency: 'USD',
    billingCycle: 'yearly',
    nextRenewalOffsetMonths: 8,
    cancelUrl: 'https://dash.cloudflare.com',
    websiteUrl: 'https://dash.cloudflare.com',
    iconSlug: 'cloudflare',
    accentColor: '#B85D19',
  },
  {
    name: 'Bouldering Gym',
    plan: 'Off-Peak Membership',
    category: 'Health & Fitness',
    status: 'active',
    amountCents: 7400,
    currency: 'USD',
    billingCycle: 'monthly',
    nextRenewalOffsetDays: 14,
    minimumTermDaysFromNow: 21,
    cancellationNoticeDays: 14,
    accentColor: '#1F5C45',
    notes: 'Requires 14 days written notice before end of minimum term.',
  },
  {
    name: 'Readwise',
    plan: 'Full',
    category: 'News & Reading',
    status: 'paused',
    amountCents: 999,
    currency: 'USD',
    billingCycle: 'monthly',
    nextRenewalOffsetDays: 30,
    cancelUrl: 'https://readwise.io/accounts/billing',
    websiteUrl: 'https://readwise.io',
    iconSlug: 'readwise',
    accentColor: '#2E4C6D',
    notes: 'Paused while catching up on reading backlog.',
  },
  {
    name: 'Adobe Creative Cloud',
    plan: 'All Apps',
    category: 'Software',
    status: 'cancelled',
    amountCents: 5999,
    currency: 'USD',
    billingCycle: 'monthly',
    nextRenewalOffsetDays: 1,
    cancelUrl: 'https://account.adobe.com/plans',
    websiteUrl: 'https://www.adobe.com',
    iconSlug: 'adobe-cc',
    accentColor: '#B52B27',
    notes: 'Replaced with Figma + Affinity.',
  },
]

export const SAMPLE_HOUSEHOLD_SEED: SampleSeedItem[] = [
  {
    name: 'Fiber Internet',
    plan: '1 Gbps Symmetric',
    category: 'Utilities & Finance',
    status: 'active',
    amountCents: 7000,
    currency: 'USD',
    billingCycle: 'monthly',
    splitCount: 2,
    nextRenewalOffsetDays: 6,
    accentColor: '#2B5B84',
    notes: 'Autopay from shared household card.',
  },
  {
    name: 'Apple One',
    plan: 'Family',
    category: 'Entertainment',
    status: 'active',
    amountCents: 2595,
    currency: 'USD',
    billingCycle: 'monthly',
    splitCount: 2,
    nextRenewalOffsetDays: 13,
    websiteUrl: 'https://www.apple.com',
    cancelUrl: 'https://apps.apple.com/account/subscriptions',
    accentColor: '#374151',
    history: [
      { amountCents: 2295, monthsAgo: 16, note: 'Original family tier' },
      { amountCents: 2595, monthsAgo: 4, note: 'Price increase' },
    ],
  },
  {
    name: 'Renters Insurance',
    plan: 'Annual policy',
    category: 'Utilities & Finance',
    status: 'active',
    amountCents: 18600,
    currency: 'USD',
    billingCycle: 'yearly',
    splitCount: 2,
    nextRenewalOffsetMonths: 3,
    accentColor: '#1F5C45',
  },
]

export interface DemoDataset {
  workspaces: WorkspaceRow[]
  subscriptions: SubscriptionRow[]
  historyBySubId: Record<string, PriceHistoryRow[]>
}

function materializeSeedList(
  items: SampleSeedItem[],
  workspaceId: string,
  prefix: string,
  today: string,
): { subs: SubscriptionRow[]; historyBySubId: Record<string, PriceHistoryRow[]> } {
  const now = new Date(`${today}T12:00:00.000Z`)
  const subs: SubscriptionRow[] = []
  const historyBySubId: Record<string, PriceHistoryRow[]> = {}

  items.forEach((item, idx) => {
    const id = `demo_${prefix}_${idx + 1}`
    const trialEndsDate = item.trialDaysLeft ? addDaysIso(today, item.trialDaysLeft) : null
    const nextRenewalDate = trialEndsDate
      ? trialEndsDate
      : item.nextRenewalOffsetMonths
        ? addMonthsIso(today, item.nextRenewalOffsetMonths)
        : addDaysIso(today, item.nextRenewalOffsetDays ?? 14)

    const minimumTermEndDate = item.minimumTermDaysFromNow
      ? addDaysIso(today, item.minimumTermDaysFromNow)
      : null

    subs.push({
      id,
      workspaceId,
      name: item.name,
      plan: item.plan ?? null,
      category: item.category,
      status: item.status,
      amountCents: item.amountCents,
      currency: item.currency,
      billingCycle: item.billingCycle,
      cycleDays: null,
      splitCount: item.splitCount ?? 1,
      paidBy: item.splitCount && item.splitCount > 1 ? 'Shared' : null,
      nextRenewalDate,
      startedDate: addMonthsIso(today, -12),
      trialEndsDate,
      minimumTermEndDate,
      cancellationNoticeDays: item.cancellationNoticeDays ?? null,
      autopay: true,
      cancelUrl: item.cancelUrl ?? null,
      websiteUrl: item.websiteUrl ?? null,
      iconSlug: item.iconSlug ?? null,
      accentColor: item.accentColor ?? null,
      customerNumber: null,
      contractNumber: null,
      notes: item.notes ?? null,
      createdAt: now,
      updatedAt: now,
    })

    if (item.history && item.history.length > 0) {
      historyBySubId[id] = item.history.map((h, hIdx) => ({
        id: `demo_ph_${prefix}_${idx + 1}_${hIdx + 1}`,
        subscriptionId: id,
        amountCents: h.amountCents,
        currency: item.currency,
        effectiveDate: addMonthsIso(today, -h.monthsAgo),
        note: h.note ?? null,
        createdAt: now,
      }))
    } else {
      historyBySubId[id] = [
        {
          id: `demo_ph_${prefix}_${idx + 1}_1`,
          subscriptionId: id,
          amountCents: item.amountCents,
          currency: item.currency,
          effectiveDate: addMonthsIso(today, -6),
          note: 'Initial price',
          createdAt: now,
        },
      ]
    }
  })

  return { subs, historyBySubId }
}

export function createDemoDataset(today = todayIso()): DemoDataset {
  const now = new Date(`${today}T12:00:00.000Z`)
  const workspaces: WorkspaceRow[] = [
    {
      id: 'ws_demo_personal',
      name: 'Personal',
      slug: 'personal-demo',
      type: 'personal',
      defaultCurrency: 'USD',
      dateFormat: 'MMM d, yyyy',
      calendarToken: 'cal_demo_preview_only',
      createdBy: 'usr_demo',
      createdAt: now,
    },
    {
      id: 'ws_demo_household',
      name: 'Household',
      slug: 'household-demo',
      type: 'household',
      defaultCurrency: 'USD',
      dateFormat: 'MMM d, yyyy',
      calendarToken: 'cal_demo_household_only',
      createdBy: 'usr_demo',
      createdAt: now,
    },
  ]

  const personal = materializeSeedList(SAMPLE_PERSONAL_SEED, 'ws_demo_personal', 'p', today)
  const household = materializeSeedList(SAMPLE_HOUSEHOLD_SEED, 'ws_demo_household', 'h', today)

  return {
    workspaces,
    subscriptions: [...personal.subs, ...household.subs],
    historyBySubId: {
      ...personal.historyBySubId,
      ...household.historyBySubId,
    },
  }
}
