import type { CSSProperties } from 'react'

interface ServiceMarkProps {
  name: string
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

export function ServiceMark({ name, accentColor, size = 'md' }: ServiceMarkProps) {
  const color = accentColor || fallbackHueColor(name)
  const words = name.trim().split(/\s+/).filter(Boolean)
  const initials =
    words.length >= 2
      ? (words[0][0] + words[1][0]).toUpperCase()
      : name.slice(0, 2).toUpperCase()

  const dims =
    size === 'sm'
      ? 'h-6 w-6 text-[10px] rounded'
      : size === 'lg'
        ? 'h-10 w-10 text-sm rounded-lg'
        : 'h-7 w-7 text-[11px] rounded-md'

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
