import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { db, ensureDatabase } from '@/db'
import { subscriptions, workspaces } from '@/db/schema'
import { generateIcalFeed } from '@/lib/ical'

export const Route = createFileRoute('/api/v1/calendar/$token')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        await ensureDatabase()
        const cleanToken = params.token.replace(/\.ics$/i, '')

        const wsRows = await db
          .select()
          .from(workspaces)
          .where(eq(workspaces.calendarToken, cleanToken))
          .limit(1)

        if (wsRows.length === 0) {
          return new Response('Calendar feed not found', { status: 404 })
        }

        const ws = wsRows[0]
        const subs = await db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.workspaceId, ws.id))

        const body = generateIcalFeed(ws.name, subs)
        return new Response(body, {
          headers: {
            'Content-Type': 'text/calendar; charset=utf-8',
            'Content-Disposition': `inline; filename="pare-${ws.slug}.ics"`,
            'Cache-Control': 'private, max-age=300',
          },
        })
      },
    },
  },
})
