import type { SubscriptionRow } from '@/db/schema'
import { formatMoney } from './currencies'
import { addDaysIso, effectiveShareCents, getCancelNoticeDeadline } from './ledger'

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

function toIcsDate(iso: string): string {
  return iso.replace(/-/g, '')
}

function rruleForCycle(cycle: SubscriptionRow['billingCycle'], cycleDays?: number | null): string {
  switch (cycle) {
    case 'weekly':
      return 'RRULE:FREQ=WEEKLY'
    case 'biweekly':
      return 'RRULE:FREQ=WEEKLY;INTERVAL=2'
    case 'monthly':
      return 'RRULE:FREQ=MONTHLY'
    case 'quarterly':
      return 'RRULE:FREQ=MONTHLY;INTERVAL=3'
    case 'semiannual':
      return 'RRULE:FREQ=MONTHLY;INTERVAL=6'
    case 'yearly':
      return 'RRULE:FREQ=YEARLY'
    case 'custom':
      return `RRULE:FREQ=DAILY;INTERVAL=${Math.max(1, cycleDays ?? 30)}`
  }
}

export function generateIcalFeed(workspaceName: string, subs: SubscriptionRow[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pare//Subscription Ledger//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcs(`Pare · ${workspaceName}`)}`,
  ]

  for (const sub of subs) {
    if (sub.status !== 'active' && sub.status !== 'trial') continue

    const share = effectiveShareCents(sub)
    const priceLabel = formatMoney(share, sub.currency)
    const dtStart = toIcsDate(sub.nextRenewalDate)
    const dtEnd = toIcsDate(addDaysIso(sub.nextRenewalDate, 1))

    lines.push(
      'BEGIN:VEVENT',
      `UID:pare-sub-${sub.id}@pare.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      rruleForCycle(sub.billingCycle, sub.cycleDays),
      `SUMMARY:${escapeIcs(`${sub.name} (${priceLabel})`)}`,
      `DESCRIPTION:${escapeIcs(
        [
          `Plan: ${sub.plan || 'Standard'}`,
          `Category: ${sub.category}`,
          sub.splitCount > 1 ? `Your share: 1/${sub.splitCount}` : null,
          sub.cancelUrl ? `Cancel: ${sub.cancelUrl}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
      )}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-P3D',
      `DESCRIPTION:${escapeIcs(`${sub.name} renews in 3 days (${priceLabel})`)}`,
      'END:VALARM',
      'END:VEVENT',
    )

    const deadline = getCancelNoticeDeadline(sub)
    if (deadline) {
      lines.push(
        'BEGIN:VEVENT',
        `UID:pare-cancel-${sub.id}@pare.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${toIcsDate(deadline)}`,
        `DTEND;VALUE=DATE:${toIcsDate(addDaysIso(deadline, 1))}`,
        `SUMMARY:${escapeIcs(`Cancel deadline: ${sub.name}`)}`,
        `DESCRIPTION:${escapeIcs(
          `Last day to give ${sub.cancellationNoticeDays}d cancellation notice for ${sub.name}.`,
        )}`,
        'END:VEVENT',
      )
    }
  }

  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}
