import { createFileRoute } from '@tanstack/react-router'
import { auth } from '@/lib/auth'
import { ensureDatabase } from '@/db'
import { getUserCount } from '@/server/context'
import { checkRateLimit, clientIpFromRequest } from '@/server/rate-limit'

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        await ensureDatabase()
        return auth.handler(request)
      },
      POST: async ({ request }) => {
        const ip = clientIpFromRequest(request)
        const limit = checkRateLimit(`auth:${ip}`, 25, 5 * 60_000)
        if (!limit.allowed) {
          return Response.json(
            { error: 'Too many authentication attempts. Please try again shortly.' },
            {
              status: 429,
              headers: { 'Retry-After': String(limit.retryAfterSeconds) },
            },
          )
        }

        await ensureDatabase()

        // Lock public sign-ups once the first owner account exists unless explicitly opted in
        const url = new URL(request.url)
        if (
          url.pathname.startsWith('/api/auth/sign-up') &&
          process.env.PARE_ALLOW_SIGNUPS !== 'true'
        ) {
          const existingUsers = await getUserCount()
          if (existingUsers > 0) {
            return Response.json(
              { error: 'Public sign-ups are disabled on this instance.' },
              { status: 403 },
            )
          }
        }

        return auth.handler(request)
      },
    },
  },
})
