import crypto from 'node:crypto'
import { db } from '@/db'
import { priceHistory, subscriptions } from '@/db/schema'
import { SAMPLE_PERSONAL_SEED } from '@/lib/demo-data'
import { addDaysIso, addMonthsIso, todayIso } from '@/lib/ledger'

export async function seedSampleSubscriptions(workspaceId: string): Promise<number> {
  const today = todayIso()
  const now = new Date()

  for (const item of SAMPLE_PERSONAL_SEED) {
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

  return SAMPLE_PERSONAL_SEED.length
}
