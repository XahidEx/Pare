interface Bucket {
  timestamps: number[]
}

const buckets = new Map<string, Bucket>()

export function checkRateLimit(
  key: string,
  maxRequests = 25,
  windowMs = 5 * 60_000,
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now()
  const cutoff = now - windowMs
  const bucket = buckets.get(key) ?? { timestamps: [] }
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff)

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? now
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
    buckets.set(key, bucket)
    return { allowed: false, retryAfterSeconds }
  }

  bucket.timestamps.push(now)
  buckets.set(key, bucket)

  // Periodically prune stale IP keys to prevent unbounded growth
  if (buckets.size > 2000) {
    for (const [k, b] of buckets.entries()) {
      if (b.timestamps.every((t) => t <= cutoff)) buckets.delete(k)
    }
  }

  return { allowed: true, retryAfterSeconds: 0 }
}

export function clientIpFromRequest(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown'
  return request.headers.get('x-real-ip') || 'local'
}
