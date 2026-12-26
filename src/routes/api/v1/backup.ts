import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createFileRoute } from '@tanstack/react-router'
import { databaseUrl, ensureDatabase, libsqlClient } from '@/db'
import { todayIso } from '@/lib/ledger'
import { resolveAuthFromHeaders } from '@/server/context'

export const Route = createFileRoute('/api/v1/backup')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const ctx = await resolveAuthFromHeaders(request.headers)
        if (!ctx) return Response.json({ error: 'Unauthorized' }, { status: 401 })

        if (!databaseUrl.startsWith('file:')) {
          return Response.json(
            { error: 'Live SQLite VACUUM backup is only available for local file databases.' },
            { status: 400 },
          )
        }

        await ensureDatabase()
        const tmpFile = path.join(
          os.tmpdir(),
          `pare-backup-${crypto.randomUUID().slice(0, 12)}.db`,
        )

        try {
          // Safe atomic snapshot even while SQLite WAL is actively receiving writes
          const escaped = tmpFile.replace(/'/g, "''")
          await libsqlClient.execute(`VACUUM INTO '${escaped}'`)
          const bytes = await fs.readFile(tmpFile)

          return new Response(new Uint8Array(bytes), {
            headers: {
              'Content-Type': 'application/vnd.sqlite3',
              'Content-Disposition': `attachment; filename="pare-backup-${todayIso()}.db"`,
              'Cache-Control': 'no-store',
            },
          })
        } catch (err) {
          return Response.json(
            {
              error: err instanceof Error ? err.message : 'Failed to create SQLite backup',
            },
            { status: 500 },
          )
        } finally {
          await fs.unlink(tmpFile).catch(() => undefined)
        }
      },
    },
  },
})
