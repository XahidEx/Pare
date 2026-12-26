import crypto from 'node:crypto'
import { db } from '@/db'
import { priceHistory, subscriptions, type BillingCycle, type SubscriptionStatus } from '@/db/schema'
import { addDaysIso, addMonthsIso, todayIso } from '@/lib/ledger'

interface SeedItem {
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

export async function seedSampleSubscriptions(workspaceId: string): Promise<number> {
  const today = todayIso()
  const now = new Date()

  const items: SeedItem[] = [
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
      notes: 'Shared with partner — 50/50 split.',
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

  for (const item of items) {
    const id = `sub_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`
    const trialEndsDate = item.trialDaysLeft ? addDaysIso(today, item.trialDaysLeft) : null
    const nextRenewalDate = trialEndsDate
      ? trialEndsDate
      : item.nextRenewalOffsetMonths
        ? addMonthsIso(today, item.nextRenewalOffsetMonths)
        : addDaysIso(today, item.nextRenewalOffsetDays ?? 14)

    const minimumTermEndDate = item.minimumTermDaysFromNow
      ? addDaysIso(today, item.minimumTermDaysFromNow)
      : null

    await db.insert(subscriptions).values({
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
      for (const h of item.history) {
        await db.insert(priceHistory).values({
          id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
          subscriptionId: id,
          amountCents: h.amountCents,
          currency: item.currency,
          effectiveDate: addMonthsIso(today, -h.monthsAgo),
          note: h.note ?? null,
          createdAt: now,
        })
      }
    } else {
      await db.insert(priceHistory).values({
        id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
        subscriptionId: id,
        amountCents: item.amountCents,
        currency: item.currency,
        effectiveDate: addMonthsIso(today, -6),
        note: 'Initial price',
        createdAt: now,
      })
    }
  }

  return items.length
}
