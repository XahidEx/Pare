import crypto from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { and, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db'
import { priceHistory, subscriptions } from '@/db/schema'
import { todayIso } from '@/lib/ledger'
import { resolveAuthFromHeaders } from '@/server/context'

const upsertPayloadSchema = z.object({
  id: z.string().min(4).max(64),
  workspaceId: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  plan: z.string().trim().max(120).nullable().optional(),
  category: z.string().trim().min(1).max(60).default('Software'),
  status: z.enum(['active', 'trial', 'paused', 'cancelled']).default('active'),
  amountCents: z.number().int().min(0).max(100_000_000),
  currency: z.string().length(3).toUpperCase().default('USD'),
  billingCycle: z
    .enum(['weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'yearly', 'custom'])
    .default('monthly'),
  cycleDays: z.number().int().min(1).max(1095).nullable().optional(),
  splitCount: z.number().int().min(1).max(20).default(1),
  paidBy: z.string().trim().max(60).nullable().optional(),
  nextRenewalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  trialEndsDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  minimumTermEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  cancellationNoticeDays: z.number().int().min(0).max(365).nullable().optional(),
  autopay: z.boolean().default(true),
  cancelUrl: z.string().max(400).nullable().optional(),
  websiteUrl: z.string().max(400).nullable().optional(),
  iconSlug: z.string().max(60).nullable().optional(),
  accentColor: z.string().max(24).nullable().optional(),
  customerNumber: z.string().max(80).nullable().optional(),
  contractNumber: z.string().max(80).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  priceChangeNote: z.string().max(200).nullable().optional(),
})

const syncOperationSchema = z.discriminatedUnion('kind', [
  z.object({
    opId: z.string().min(1),
    workspaceId: z.string().min(1),
    kind: z.literal('upsert_subscription'),
    clientUpdatedAt: z.number().int().positive(),
    payload: upsertPayloadSchema,
  }),
  z.object({
    opId: z.string().min(1),
    workspaceId: z.string().min(1),
    kind: z.literal('delete_subscription'),
    clientUpdatedAt: z.number().int().positive(),
    payload: z.object({ id: z.string().min(1) }),
  }),
  z.object({
    opId: z.string().min(1),
    workspaceId: z.string().min(1),
    kind: z.literal('bulk_status'),
    clientUpdatedAt: z.number().int().positive(),
    payload: z.object({
      ids: z.array(z.string().min(1)).min(1),
      status: z.enum(['active', 'trial', 'paused', 'cancelled']),
    }),
  }),
])

const syncRequestSchema = z.object({
  operations: z.array(syncOperationSchema).max(200),
})

export const Route = createFileRoute('/api/v1/sync')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ctx = await resolveAuthFromHeaders(request.headers)
        if (!ctx) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        const body = await request.json().catch(() => null)
        const parsed = syncRequestSchema.safeParse(body)
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid sync payload', details: parsed.error.flatten() },
            { status: 400 },
          )
        }

        const allowedWorkspaceIds = new Set(ctx.workspaces.map((w) => w.id))
        const appliedOpIds: string[] = []
        const skippedOpIds: string[] = []

        for (const op of parsed.data.operations) {
          if (!allowedWorkspaceIds.has(op.workspaceId)) {
            skippedOpIds.push(op.opId)
            continue
          }

          const clientDate = new Date(op.clientUpdatedAt)

          if (op.kind === 'upsert_subscription') {
            const p = op.payload
            const existingRows = await db
              .select()
              .from(subscriptions)
              .where(
                and(eq(subscriptions.id, p.id), eq(subscriptions.workspaceId, op.workspaceId)),
              )
              .limit(1)

            if (existingRows.length === 0) {
              await db.insert(subscriptions).values({
                id: p.id,
                workspaceId: op.workspaceId,
                name: p.name,
                plan: p.plan ?? null,
                category: p.category,
                status: p.status,
                amountCents: p.amountCents,
                currency: p.currency,
                billingCycle: p.billingCycle,
                cycleDays: p.billingCycle === 'custom' ? p.cycleDays ?? 30 : null,
                splitCount: p.splitCount,
                paidBy: p.paidBy ?? null,
                nextRenewalDate: p.nextRenewalDate,
                startedDate: p.startedDate ?? todayIso(clientDate),
                trialEndsDate: p.trialEndsDate ?? null,
                minimumTermEndDate: p.minimumTermEndDate ?? null,
                cancellationNoticeDays: p.cancellationNoticeDays ?? null,
                autopay: p.autopay,
                cancelUrl: p.cancelUrl ?? null,
                websiteUrl: p.websiteUrl ?? null,
                iconSlug: p.iconSlug ?? null,
                accentColor: p.accentColor ?? null,
                customerNumber: p.customerNumber ?? null,
                contractNumber: p.contractNumber ?? null,
                notes: p.notes ?? null,
                createdAt: clientDate,
                updatedAt: clientDate,
              })

              await db.insert(priceHistory).values({
                id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
                subscriptionId: p.id,
                amountCents: p.amountCents,
                currency: p.currency,
                effectiveDate: p.startedDate ?? todayIso(clientDate),
                note: 'Synced from offline device',
                createdAt: clientDate,
              })

              appliedOpIds.push(op.opId)
            } else {
              const existing = existingRows[0]
              const serverUpdatedMs =
                existing.updatedAt instanceof Date
                  ? existing.updatedAt.getTime()
                  : Number(existing.updatedAt) * 1000

              // Last-Write-Wins conflict resolution: skip stale offline edits
              if (serverUpdatedMs > op.clientUpdatedAt) {
                skippedOpIds.push(op.opId)
                continue
              }

              await db
                .update(subscriptions)
                .set({
                  name: p.name,
                  plan: p.plan ?? null,
                  category: p.category,
                  status: p.status,
                  amountCents: p.amountCents,
                  currency: p.currency,
                  billingCycle: p.billingCycle,
                  cycleDays: p.billingCycle === 'custom' ? p.cycleDays ?? 30 : null,
                  splitCount: p.splitCount,
                  paidBy: p.paidBy ?? null,
                  nextRenewalDate: p.nextRenewalDate,
                  trialEndsDate: p.trialEndsDate ?? null,
                  minimumTermEndDate: p.minimumTermEndDate ?? null,
                  cancellationNoticeDays: p.cancellationNoticeDays ?? null,
                  autopay: p.autopay,
                  cancelUrl: p.cancelUrl ?? null,
                  websiteUrl: p.websiteUrl ?? null,
                  iconSlug: p.iconSlug ?? null,
                  accentColor: p.accentColor ?? null,
                  customerNumber: p.customerNumber ?? null,
                  contractNumber: p.contractNumber ?? null,
                  notes: p.notes ?? null,
                  updatedAt: clientDate,
                })
                .where(eq(subscriptions.id, p.id))

              if (existing.amountCents !== p.amountCents || existing.currency !== p.currency) {
                await db.insert(priceHistory).values({
                  id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
                  subscriptionId: p.id,
                  amountCents: p.amountCents,
                  currency: p.currency,
                  effectiveDate: todayIso(clientDate),
                  note: p.priceChangeNote || 'Price updated offline',
                  createdAt: clientDate,
                })
              }

              appliedOpIds.push(op.opId)
            }
          } else if (op.kind === 'delete_subscription') {
            await db
              .delete(subscriptions)
              .where(
                and(
                  eq(subscriptions.id, op.payload.id),
                  eq(subscriptions.workspaceId, op.workspaceId),
                ),
              )
            appliedOpIds.push(op.opId)
          } else if (op.kind === 'bulk_status') {
            await db
              .update(subscriptions)
              .set({ status: op.payload.status, updatedAt: clientDate })
              .where(
                and(
                  eq(subscriptions.workspaceId, op.workspaceId),
                  inArray(subscriptions.id, op.payload.ids),
                ),
              )
            appliedOpIds.push(op.opId)
          }
        }

        return Response.json({
          appliedOpIds,
          skippedOpIds,
          serverTime: new Date().toISOString(),
        })
      },
    },
  },
})
