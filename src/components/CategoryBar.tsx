import { formatMoney } from '@/lib/currencies'
import type { CategoryBreakdownItem } from '@/lib/ledger'

// 10 distinct muted editorial swatches so categories never collide
const EDITORIAL_BAR_SWATCHES = [
  '#1F5C45',
  '#3B6998',
  '#A1672A',
  '#8C4A52',
  '#5A6B4C',
  '#6E5A82',
  '#2E7575',
  '#9A7B4F',
  '#6B7280',
  '#B05A3C',
]

export function CategoryBar({
  categories,
  currency,
}: {
  categories: CategoryBreakdownItem[]
  currency: string
}) {
  if (categories.length === 0) return null

  return (
    <div className="space-y-3">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--inset)]">
        {categories.map((c, idx) => (
          <div
            key={c.category}
            style={{
              width: `${Math.max(c.sharePercent, 1.5)}%`,
              backgroundColor: EDITORIAL_BAR_SWATCHES[idx % EDITORIAL_BAR_SWATCHES.length],
            }}
            className="h-full border-r border-[var(--sheet)] last:border-r-0"
            title={`${c.category}: ${formatMoney(c.monthlyCents, currency)}/mo (${c.sharePercent}%)`}
          />
        ))}
      </div>

      <div className="divide-y divide-[var(--hairline)]">
        {categories.map((c, idx) => (
          <div
            key={c.category}
            className="flex items-center justify-between gap-3 py-2.5 text-[13px]"
          >
            <div className="flex items-start gap-2.5 min-w-0 sm:items-center">
              <span
                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-[2px] sm:mt-0"
                style={{
                  backgroundColor: EDITORIAL_BAR_SWATCHES[idx % EDITORIAL_BAR_SWATCHES.length],
                }}
              />
              <div className="min-w-0 sm:flex sm:items-baseline sm:gap-2">
                <div className="font-medium text-[var(--ink)]">{c.category}</div>
                <div className="text-xs text-[var(--ink-muted)] tabular">
                  {c.count} {c.count === 1 ? 'service' : 'services'}
                </div>
              </div>
            </div>
            <div className="flex items-baseline gap-2.5 shrink-0 tabular">
              <span className="font-semibold text-[var(--ink)]">
                {formatMoney(c.monthlyCents, currency)}/mo
              </span>
              <span className="w-9 text-right text-xs text-[var(--ink-muted)]">
                {c.sharePercent.toFixed(0)}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
