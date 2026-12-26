import { useEffect, useState, type CSSProperties } from 'react'

interface ServiceMarkProps {
  name: string
  websiteUrl?: string | null
  accentColor?: string | null
  size?: 'sm' | 'md' | 'lg'
}

function fallbackHueColor(name: string): string {
  const palette = [
    '#1F5C45',
    '#2B5B84',
    '#8B4A3B',
    '#6B4E71',
    '#8F6024',
    '#3E5C5A',
    '#4A5568',
  ]
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0
  }
  return palette[Math.abs(hash) % palette.length]
}

export function extractServiceDomain(
  websiteUrl?: string | null,
  name?: string,
): string | null {
  const tryParse = (candidate: string): string | null => {
    const trimmed = candidate.trim()
    if (!trimmed) return null
    try {
      const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
      const host = new URL(withScheme).hostname.toLowerCase().replace(/^www\./, '')
      if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) && !host.endsWith('.local')) {
        return host
      }
    } catch {
      // ignore
    }
    return null
  }

  if (websiteUrl) {
    const fromUrl = tryParse(websiteUrl)
    if (fromUrl) return fromUrl
  }

  // Handle domain-like service names (e.g. "fish.audio", "character.ai")
  if (name && /^[a-z0-9-]+\.[a-z]{2,}$/i.test(name.trim())) {
    return tryParse(name.trim())
  }

  return null
}

export function ServiceMark({ name, websiteUrl, accentColor, size = 'md' }: ServiceMarkProps) {
  const domain = extractServiceDomain(websiteUrl, name)
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [domain])

  const dims =
    size === 'sm'
      ? 'h-6 w-6 text-[10px] rounded'
      : size === 'lg'
        ? 'h-10 w-10 text-sm rounded-lg'
        : 'h-8 w-8 text-[11px] rounded-md'

  if (domain && !imgFailed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[var(--hairline)] bg-[var(--sheet)] p-1 select-none ${dims}`}
        aria-hidden="true"
      >
        <img
          src={`/api/icon?domain=${encodeURIComponent(domain)}`}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-[3px] object-contain"
        />
      </span>
    )
  }

  const color = accentColor || fallbackHueColor(name)
  const words = name.trim().split(/\s+/).filter(Boolean)
  const initials =
    words.length >= 2
      ? (words[0][0] + words[1][0]).toUpperCase()
      : name.slice(0, 2).toUpperCase()

  const style: CSSProperties = {
    backgroundColor: `color-mix(in srgb, ${color} 11%, var(--sheet))`,
    borderColor: `color-mix(in srgb, ${color} 26%, var(--hairline))`,
    color,
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border font-semibold tracking-tight select-none ${dims}`}
      style={style}
      aria-hidden="true"
    >
      {initials}
    </span>
  )
}
