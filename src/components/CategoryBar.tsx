import { formatMoney } from '@/lib/currencies'
import type { CategoryBreakdownItem } from '@/lib/ledger'

const EDITORIAL_BAR_SWATCHES = [
  '#1F5C45',
  '#4A6B82',
  '#A1672A',
  '#7D4F50',
  '#5A6650',
  '#746C80',
  '#9A8A78',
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
            className="flex items-center justify-between gap-4 py-2 text-[13px]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                style={{
                  backgroundColor: EDITORIAL_BAR_SWATCHES[idx % EDITORIAL_BAR_SWATCHES.length],
                }}
              />
              <span className="truncate font-medium text-[var(--ink)]">{c.category}</span>
              <span className="shrink-0 text-xs text-[var(--ink-muted)] tabular">
                {c.count} {c.count === 1 ? 'service' : 'services'}
              </span>
            </div>
            <div className="flex items-baseline gap-3 shrink-0 tabular">
              <span className="font-semibold text-[var(--ink)]">
                {formatMoney(c.monthlyCents, currency)}/mo
              </span>
              <span className="w-10 text-right text-xs text-[var(--ink-muted)]">
                {c.sharePercent.toFixed(0)}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
