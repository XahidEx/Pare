import crypto from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { and, eq } from 'drizzle-orm'
import { db } from '@/db'
import { priceHistory, subscriptions, type BillingCycle } from '@/db/schema'
import { formatMoney } from '@/lib/currencies'
import { computeLedgerSummary, todayIso } from '@/lib/ledger'
import { resolveAuthFromHeaders } from '@/server/context'
import { getFxRatesMap } from '@/server/fx'

const MCP_TOOLS = [
  {
    name: 'list_subscriptions',
    description: 'List all subscriptions in the authenticated Pare workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['active', 'trial', 'paused', 'cancelled'] },
      },
    },
  },
  {
    name: 'get_summary',
    description:
      'Get monthly commitment, annual run rate, sinking fund target, upcoming renewals, and 12-month spike forecast.',
    inputSchema: {
      type: 'object',
      properties: {
        currency: { type: 'string', description: 'Optional 3-letter ISO currency code' },
      },
    },
  },
  {
    name: 'create_subscription',
    description: 'Add a new subscription to the Pare ledger.',
    inputSchema: {
      type: 'object',
      required: ['name', 'amount', 'nextRenewalDate'],
      properties: {
        name: { type: 'string' },
        amount: { type: 'number', description: 'Price in major currency units, e.g. 17.99' },
        currency: { type: 'string', default: 'USD' },
        billingCycle: {
          type: 'string',
          enum: ['weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'yearly'],
          default: 'monthly',
        },
        category: { type: 'string', default: 'Software' },
        splitCount: { type: 'number', default: 1 },
        nextRenewalDate: { type: 'string', description: 'YYYY-MM-DD' },
      },
    },
  },
  {
    name: 'delete_subscription',
    description: 'Delete a subscription by ID.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
  },
]

interface JsonRpcRequest {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: Record<string, unknown>
}

export const Route = createFileRoute('/api/mcp')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ctx = await resolveAuthFromHeaders(request.headers)
        if (!ctx) {
          return Response.json(
            { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized' } },
            { status: 401 },
          )
        }

        const req = (await request.json().catch(() => null)) as JsonRpcRequest | null
        if (!req || req.jsonrpc !== '2.0' || !req.method) {
          return Response.json(
            { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } },
            { status: 400 },
          )
        }

        const reply = (result: unknown) =>
          Response.json({ jsonrpc: '2.0', id: req.id ?? null, result })

        if (req.method === 'initialize') {
          return reply({
            protocolVersion: '2025-03-26',
            capabilities: { tools: {} },
            serverInfo: { name: 'pare-mcp', version: '0.2.0' },
          })
        }

        if (req.method === 'tools/list') {
          return reply({ tools: MCP_TOOLS })
        }

        if (req.method === 'tools/call') {
          const toolName = String(req.params?.name || '')
          const args = (req.params?.arguments ?? {}) as Record<string, unknown>

          if (toolName === 'list_subscriptions') {
            const rows = await db
              .select()
              .from(subscriptions)
              .where(eq(subscriptions.workspaceId, ctx.activeWorkspace.id))
            const filtered = args.status
              ? rows.filter((r) => r.status === args.status)
              : rows
            return reply({
              content: [{ type: 'text', text: JSON.stringify(filtered, null, 2) }],
            })
          }

          if (toolName === 'get_summary') {
            const [rows, fx] = await Promise.all([
              db
                .select()
                .from(subscriptions)
                .where(eq(subscriptions.workspaceId, ctx.activeWorkspace.id)),
              getFxRatesMap(),
            ])
            const currency =
              typeof args.currency === 'string' && args.currency.length === 3
                ? args.currency.toUpperCase()
                : ctx.activeWorkspace.defaultCurrency
            const summary = computeLedgerSummary(rows, currency, fx.rates)
            return reply({
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    {
                      currency,
                      monthlyCommitment: formatMoney(summary.monthlyCommitmentCents, currency),
                      annualRunRate: formatMoney(summary.annualRunRateCents, currency),
                      sinkingFundMonthly: formatMoney(summary.sinkingFundMonthlyCents, currency),
                      counts: summary.counts,
                      urgentActions: summary.urgentActions,
                      spikeMonths: summary.forecast.filter((m) => m.isSpike),
                    },
                    null,
                    2,
                  ),
                },
              ],
            })
          }

          if (toolName === 'create_subscription') {
            const name = String(args.name || '').trim()
            const amount = Number(args.amount)
            const nextRenewalDate = String(args.nextRenewalDate || '')
            if (!name || !Number.isFinite(amount) || !/^\d{4}-\d{2}-\d{2}$/.test(nextRenewalDate)) {
              return reply({
                isError: true,
                content: [{ type: 'text', text: 'Invalid name, amount, or nextRenewalDate' }],
              })
            }
            const amountCents = Math.round(amount * 100)
            const currency = String(args.currency || ctx.activeWorkspace.defaultCurrency).toUpperCase()
            const billingCycle = (args.billingCycle as BillingCycle) || 'monthly'
            const now = new Date()
            const id = `sub_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`

            await db.insert(subscriptions).values({
              id,
              workspaceId: ctx.activeWorkspace.id,
              name,
              plan: null,
              category: String(args.category || 'Software'),
              status: 'active',
              amountCents,
              currency,
              billingCycle,
              cycleDays: null,
              splitCount: Math.max(1, Number(args.splitCount) || 1),
              paidBy: null,
              nextRenewalDate,
              startedDate: todayIso(),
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
              notes: 'Added via MCP',
              createdAt: now,
              updatedAt: now,
            })
            await db.insert(priceHistory).values({
              id: `ph_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
              subscriptionId: id,
              amountCents,
              currency,
              effectiveDate: todayIso(),
              note: 'Created via MCP',
              createdAt: now,
            })

            return reply({
              content: [{ type: 'text', text: `Created subscription ${name} (${id}).` }],
            })
          }

          if (toolName === 'delete_subscription') {
            const id = String(args.id || '')
            await db
              .delete(subscriptions)
              .where(
                and(
                  eq(subscriptions.id, id),
                  eq(subscriptions.workspaceId, ctx.activeWorkspace.id),
                ),
              )
            return reply({
              content: [{ type: 'text', text: `Deleted subscription ${id}.` }],
            })
          }

          return Response.json(
            { jsonrpc: '2.0', id: req.id ?? null, error: { code: -32601, message: 'Unknown tool' } },
            { status: 404 },
          )
        }

        return Response.json(
          { jsonrpc: '2.0', id: req.id ?? null, error: { code: -32601, message: 'Method not found' } },
          { status: 404 },
        )
      },
    },
  },
})
