import crypto from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { and, desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db'
import { priceHistory, subscriptions } from '@/db/schema'
import { todayIso } from '@/lib/ledger'
import { resolveAuthFromHeaders } from '@/server/context'

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  plan: z.string().trim().max(120).nullable().optional(),
  category: z.string().trim().min(1).optional(),
  status: z.enum(['active', 'trial', 'paused', 'cancelled']).optional(),
  amountCents: z.number().int().min(0).optional(),
  currency: z.string().length(3).toUpperCase().optional(),
  billingCycle: z
    .enum(['weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'yearly', 'custom'])
    .optional(),
  splitCount: z.number().int().min(1).max(20).optional(),
  nextRenewalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  cancelUrl: z.string().max(400).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  priceChangeNote: z.string().max(200).optional(),
})

export const Route = createFileRoute('/api/v1/subscriptions/$id')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const ctx = await resolveAuthFromHeaders(request.headers)
        if (!ctx) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        const rows = await db
          .select()
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.id, params.id),
              eq(subscriptions.workspaceId, ctx.activeWorkspace.id),
            ),
          )
          .limit(1)

        if (rows.length === 0) return Response.json({ error: 'Not found' }, { status: 404 })

        const history = await db
          .select()
          .from(priceHistory)
          .where(eq(priceHistory.subscriptionId, params.id))
          .orderBy(desc(priceHistory.effectiveDate))

        return Response.json({ subscription: rows[0], priceHistory: history })
      },
      PATCH: async ({ request, params }) => {
        const ctx = await resolveAuthFromHeaders(request.headers)
        if (!ctx) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        const existing = await db
          .select()
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.id, params.id),
              eq(subscriptions.workspaceId, ctx.activeWorkspace.id),
            ),
          )
          .limit(1)

        if (existing.length === 0) return Response.json({ error: 'Not found' }, { status: 404 })

        const body = await request.json().catch(() => null)
        const parsed = patchSchema.safeParse(body)
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid payload', details: parsed.error.flatten() },
            { status: 400 },
          )
        }

        const curr = existing[0]
        const data = parsed.data
        const now = new Date()
        const { priceChangeNote, ...updates } = data

        await db
          .update(subscriptions)
          .set({ ...updates, updatedAt: now })
          .where(eq(subscriptions.id, params.id))

        const nextAmount = data.amountCents ?? curr.amountCents
        const nextCurrency = data.currency ?? curr.currency
        if (nextAmount !== curr.amountCents || nextCurrency !== curr.currency) {
          await db.insert(priceHistory).values({
            id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
            subscriptionId: params.id,
            amountCents: nextAmount,
            currency: nextCurrency,
            effectiveDate: todayIso(),
            note: priceChangeNote || 'Updated via API',
            createdAt: now,
          })
        }

        const updated = await db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.id, params.id))
          .limit(1)

        return Response.json(updated[0])
      },
      DELETE: async ({ request, params }) => {
        const ctx = await resolveAuthFromHeaders(request.headers)
        if (!ctx) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        await db
          .delete(subscriptions)
          .where(
            and(
              eq(subscriptions.id, params.id),
              eq(subscriptions.workspaceId, ctx.activeWorkspace.id),
            ),
          )

        return Response.json({ ok: true })
      },
    },
  },
})
