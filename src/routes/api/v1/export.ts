import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { db } from '@/db'
import { subscriptions } from '@/db/schema'
import { resolveAuthFromHeaders } from '@/server/context'

function csvEscape(value: string | number | boolean | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value)
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

export const Route = createFileRoute('/api/v1/export')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const ctx = await resolveAuthFromHeaders(
          request.headers,
          url.searchParams.get('workspaceId'),
        )
        if (!ctx) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        const format = (url.searchParams.get('format') || 'json').toLowerCase()
        const rows = await db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.workspaceId, ctx.activeWorkspace.id))
          .orderBy(subscriptions.nextRenewalDate)

        if (format === 'csv') {
          const headers = [
            'Name',
            'Plan',
            'Category',
            'Status',
            'Amount',
            'Currency',
            'BillingCycle',
            'SplitCount',
            'NextRenewalDate',
            'TrialEndsDate',
            'MinimumTermEndDate',
            'CancellationNoticeDays',
            'CancelUrl',
            'Notes',
          ]
          const lines = [
            headers.join(','),
            ...rows.map((r) =>
              [
                r.name,
                r.plan,
                r.category,
                r.status,
                (r.amountCents / 100).toFixed(2),
                r.currency,
                r.billingCycle,
                r.splitCount,
                r.nextRenewalDate,
                r.trialEndsDate,
                r.minimumTermEndDate,
                r.cancellationNoticeDays,
                r.cancelUrl,
                r.notes,
              ]
                .map(csvEscape)
                .join(','),
            ),
          ]

          return new Response(lines.join('\n') + '\n', {
            headers: {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': `attachment; filename="pare-${ctx.activeWorkspace.slug}.csv"`,
            },
          })
        }

        return new Response(
          JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              workspace: ctx.activeWorkspace.name,
              subscriptions: rows,
            },
            null,
            2,
          ),
          {
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Content-Disposition': `attachment; filename="pare-${ctx.activeWorkspace.slug}.json"`,
            },
          },
        )
      },
    },
  },
})
