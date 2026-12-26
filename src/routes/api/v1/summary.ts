import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { db } from '@/db'
import { subscriptions } from '@/db/schema'
import { computeLedgerSummary } from '@/lib/ledger'
import { resolveAuthFromHeaders } from '@/server/context'
import { getFxRatesMap } from '@/server/fx'

export const Route = createFileRoute('/api/v1/summary')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const ctx = await resolveAuthFromHeaders(
          request.headers,
          url.searchParams.get('workspaceId'),
        )
        if (!ctx) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        const displayCurrency =
          url.searchParams.get('currency')?.toUpperCase() || ctx.activeWorkspace.defaultCurrency

        const [subs, fx] = await Promise.all([
          db
            .select()
            .from(subscriptions)
            .where(eq(subscriptions.workspaceId, ctx.activeWorkspace.id)),
          getFxRatesMap(),
        ])

        const summary = computeLedgerSummary(subs, displayCurrency, fx.rates)
        return Response.json({
          workspace: { id: ctx.activeWorkspace.id, name: ctx.activeWorkspace.name },
          summary,
        })
      },
    },
  },
})
