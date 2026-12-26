import crypto from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db'
import { priceHistory, subscriptions } from '@/db/schema'
import { todayIso } from '@/lib/ledger'
import { resolveAuthFromHeaders } from '@/server/context'

const createApiSchema = z.object({
  name: z.string().trim().min(1).max(120),
  plan: z.string().trim().max(120).nullable().optional(),
  category: z.string().trim().default('Software'),
  status: z.enum(['active', 'trial', 'paused', 'cancelled']).default('active'),
  amountCents: z.number().int().min(0),
  currency: z.string().length(3).toUpperCase().default('USD'),
  billingCycle: z
    .enum(['weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'yearly', 'custom'])
    .default('monthly'),
  cycleDays: z.number().int().min(1).max(1095).nullable().optional(),
  splitCount: z.number().int().min(1).max(20).default(1),
  nextRenewalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  trialEndsDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  minimumTermEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  cancellationNoticeDays: z.number().int().min(0).max(365).nullable().optional(),
  cancelUrl: z.string().max(400).nullable().optional(),
  websiteUrl: z.string().max(400).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
})

export const Route = createFileRoute('/api/v1/subscriptions')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const ctx = await resolveAuthFromHeaders(
          request.headers,
          url.searchParams.get('workspaceId'),
        )
        if (!ctx) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        const rows = await db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.workspaceId, ctx.activeWorkspace.id))
          .orderBy(subscriptions.nextRenewalDate)

        return Response.json({
          workspace: { id: ctx.activeWorkspace.id, name: ctx.activeWorkspace.name },
          subscriptions: rows,
        })
      },
      POST: async ({ request }) => {
        const ctx = await resolveAuthFromHeaders(request.headers)
        if (!ctx) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        const body = await request.json().catch(() => null)
        const parsed = createApiSchema.safeParse(body)
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid request body', details: parsed.error.flatten() },
            { status: 400 },
          )
        }

        const data = parsed.data
        const now = new Date()
        const id = `sub_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`

        const record = {
          id,
          workspaceId: ctx.activeWorkspace.id,
          name: data.name,
          plan: data.plan ?? null,
          category: data.category,
          status: data.status,
          amountCents: data.amountCents,
          currency: data.currency,
          billingCycle: data.billingCycle,
          cycleDays: data.billingCycle === 'custom' ? data.cycleDays ?? 30 : null,
          splitCount: data.splitCount,
          paidBy: null,
          nextRenewalDate: data.nextRenewalDate,
          startedDate: todayIso(),
          trialEndsDate: data.trialEndsDate ?? null,
          minimumTermEndDate: data.minimumTermEndDate ?? null,
          cancellationNoticeDays: data.cancellationNoticeDays ?? null,
          autopay: true,
          cancelUrl: data.cancelUrl ?? null,
          websiteUrl: data.websiteUrl ?? null,
          iconSlug: null,
          accentColor: null,
          customerNumber: null,
          contractNumber: null,
          notes: data.notes ?? null,
          createdAt: now,
          updatedAt: now,
        }

        await db.insert(subscriptions).values(record)
        await db.insert(priceHistory).values({
          id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
          subscriptionId: id,
          amountCents: data.amountCents,
          currency: data.currency,
          effectiveDate: todayIso(),
          note: 'Created via API',
          createdAt: now,
        })

        return Response.json(record, { status: 201 })
      },
    },
  },
})
