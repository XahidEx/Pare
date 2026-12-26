import { createFileRoute } from '@tanstack/react-router'
import { ensureDatabase, libsqlClient } from '@/db'

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        try {
          await ensureDatabase()
          await libsqlClient.execute('SELECT 1')
          return Response.json({
            status: 'ok',
            service: 'pare',
            version: '0.1.0',
            timestamp: new Date().toISOString(),
          })
        } catch (err) {
          return Response.json(
            {
              status: 'error',
              error: err instanceof Error ? err.message : 'Database check failed',
            },
            { status: 503 },
          )
        }
      },
    },
  },
})
