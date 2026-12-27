import fs from 'node:fs/promises'
import path from 'node:path'
import { createFileRoute } from '@tanstack/react-router'
import { SERVICE_CATALOG } from '@/lib/catalog'
import { SAMPLE_HOUSEHOLD_SEED, SAMPLE_PERSONAL_SEED } from '@/lib/demo-data'
import { resolveAuthFromHeaders } from '@/server/context'
import { checkRateLimit, clientIpFromRequest } from '@/server/rate-limit'

const ICON_CACHE_DIR = path.resolve(process.cwd(), 'data', 'icons')
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000 // 30 days
const MAX_ICON_BYTES = 256 * 1024 // 256 KB safety cap
const MAX_CACHED_DOMAINS = 500

const VALID_DOMAIN_REGEX =
  /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

function sanitizeDomain(raw: string | null | undefined): string | null {
  if (!raw) return null
  let cleaned = raw.trim().toLowerCase()
  cleaned = cleaned.replace(/^https?:\/\//, '').split('/')[0]?.split('?')[0]?.split(':')[0] || ''
  cleaned = cleaned.replace(/^www\./, '')

  // Reject IPs, localhost, and internal hostnames to prevent SSRF
  if (
    !cleaned ||
    cleaned === 'localhost' ||
    cleaned.endsWith('.local') ||
    cleaned.endsWith('.internal') ||
    /^\d+\.\d+\.\d+\.\d+$/.test(cleaned) ||
    !VALID_DOMAIN_REGEX.test(cleaned)
  ) {
    return null
  }
  return cleaned
}

// Domains used by the built-in catalog, public homepage preview, and /demo sandbox
const PUBLIC_ICON_DOMAINS: Set<string> = (() => {
  const set = new Set<string>()
  const addUrl = (u?: string | null) => {
    const d = sanitizeDomain(u)
    if (d) set.add(d)
  }
  for (const svc of SERVICE_CATALOG) {
    addUrl(svc.websiteUrl)
    addUrl(svc.cancelUrl)
  }
  for (const seed of [...SAMPLE_PERSONAL_SEED, ...SAMPLE_HOUSEHOLD_SEED]) {
    addUrl(seed.websiteUrl)
    addUrl(seed.cancelUrl)
  }
  return set
})()

function guessContentType(header: string | null, bytes: Uint8Array): string | null {
  const ct = (header || '').split(';')[0]?.trim().toLowerCase()
  if (ct && ct.startsWith('image/')) return ct

  // Magic byte sniffing for PNG / ICO / SVG / WEBP / JPEG
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png'
  }
  if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) {
    return 'image/x-icon'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) {
    return 'image/webp'
  }
  return null
}

async function fetchIconBytes(domain: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const sources = [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`,
    `https://${domain}/favicon.ico`,
  ]

  for (const url of sources) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Pare/0.2 (+https://github.com/XahidEx/Pare)',
          Accept: 'image/png,image/webp,image/svg+xml,image/x-icon,image/*;q=0.8',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(4500),
      })
      if (!res.ok) continue

      const buf = new Uint8Array(await res.arrayBuffer())
      if (buf.length < 40 || buf.length > MAX_ICON_BYTES) continue

      const contentType = guessContentType(res.headers.get('content-type'), buf)
      if (!contentType) continue

      return { bytes: buf, contentType }
    } catch {
      // Try next upstream icon source
    }
  }

  return null
}

export const Route = createFileRoute('/api/icon')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const domain = sanitizeDomain(url.searchParams.get('domain'))
        if (!domain) {
          return new Response(null, { status: 400 })
        }

        // Prevent anonymous arbitrary-domain favicon proxying on public instances
        if (!PUBLIC_ICON_DOMAINS.has(domain)) {
          const ctx = await resolveAuthFromHeaders(request.headers)
          if (!ctx) {
            return new Response(null, { status: 401 })
          }
        }

        const safeFile = domain.replace(/[^a-z0-9.-]/g, '_')
        const dataPath = path.join(ICON_CACHE_DIR, `${safeFile}.bin`)
        const metaPath = path.join(ICON_CACHE_DIR, `${safeFile}.json`)

        // 1. Serve from local disk cache if fresh
        try {
          const [metaRaw, bytes] = await Promise.all([
            fs.readFile(metaPath, 'utf8'),
            fs.readFile(dataPath),
          ])
          const meta = JSON.parse(metaRaw) as { contentType: string; cachedAt: number }
          if (Date.now() - meta.cachedAt < CACHE_TTL_MS && bytes.length > 0) {
            return new Response(new Uint8Array(bytes), {
              headers: {
                'Content-Type': meta.contentType,
                'Cache-Control': 'public, max-age=2592000, immutable',
              },
            })
          }
        } catch {
          // Cache miss
        }

        // Rate-limit upstream cache misses per client IP
        const ip = clientIpFromRequest(request)
        const limit = checkRateLimit(`icon:${ip}`, 45, 5 * 60_000)
        if (!limit.allowed) {
          return new Response(null, {
            status: 429,
            headers: { 'Retry-After': String(limit.retryAfterSeconds) },
          })
        }

        // 2. Fetch upstream once on the server, cache to disk (bounded)
        const fetched = await fetchIconBytes(domain)
        if (!fetched) {
          return new Response(null, {
            status: 404,
            headers: { 'Cache-Control': 'public, max-age=3600' },
          })
        }

        try {
          await fs.mkdir(ICON_CACHE_DIR, { recursive: true })
          const existing = await fs.readdir(ICON_CACHE_DIR)
          const metaCount = existing.filter((f) => f.endsWith('.json')).length
          if (metaCount < MAX_CACHED_DOMAINS) {
            await Promise.all([
              fs.writeFile(dataPath, fetched.bytes),
              fs.writeFile(
                metaPath,
                JSON.stringify({ contentType: fetched.contentType, cachedAt: Date.now() }),
              ),
            ])
          }
        } catch {
          // Non-fatal if read-only filesystem
        }

        return new Response(new Uint8Array(fetched.bytes), {
          headers: {
            'Content-Type': fetched.contentType,
            'Cache-Control': 'public, max-age=2592000, immutable',
          },
        })
      },
    },
  },
})
