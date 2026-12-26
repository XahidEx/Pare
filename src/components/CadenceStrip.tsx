import { useState } from 'react'
import { formatMoney } from '@/lib/currencies'
import type { ForecastMonth } from '@/lib/ledger'

interface CadenceStripProps {
  forecast: ForecastMonth[]
  currency: string
  selectedMonthKey?: string | null
  onSelectMonth?: (monthKey: string | null) => void
}

export function CadenceStrip({
  forecast,
  currency,
  selectedMonthKey,
  onSelectMonth,
}: CadenceStripProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)

  if (forecast.length === 0) return null

  const maxCents = Math.max(...forecast.map((m) => m.totalCents), 1)
  const avgCents = Math.round(
    forecast.reduce((sum, m) => sum + m.totalCents, 0) / forecast.length,
  )
  const avgHeightPct = Math.min(100, Math.round((avgCents / maxCents) * 100))

  const activeKey = hoveredKey ?? selectedMonthKey ?? null
  const activeMonth = forecast.find((m) => m.monthKey === activeKey) ?? null
  const spikeCount = forecast.filter((m) => m.isSpike).length

  return (
    <section
      aria-label="12-month renewal cadence"
      className="pare-sheet px-5 py-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[13px] font-medium tracking-tight text-[var(--ink)]">
            12-month cash outflow
          </h2>
          <span className="text-xs text-[var(--ink-muted)] tabular">
            Avg {formatMoney(avgCents, currency)}/mo
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs">
          {activeMonth ? (
            <div className="flex items-center gap-2 tabular">
              <span className="font-medium text-[var(--ink)]">
                {activeMonth.fullLabel}
              </span>
              <span className="text-[var(--ink)] font-semibold">
                {formatMoney(activeMonth.totalCents, currency)}
              </span>
              {activeMonth.isSpike && (
                <span className="rounded px-1.5 py-0.5 text-[11px] font-medium bg-[var(--ochre-soft)] text-[var(--ochre)] border border-[var(--ochre-border)]">
                  +{formatMoney(activeMonth.deltaVsAverageCents, currency)} spike
                </span>
              )}
              <span className="hidden sm:inline text-[var(--ink-muted)]">
                · {activeMonth.events.length} charge{activeMonth.events.length === 1 ? '' : 's'}
              </span>
            </div>
          ) : (
            <span className="text-[var(--ink-muted)]">
              {spikeCount > 0 ? (
                <>
                  <span
                    className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
                    style={{ backgroundColor: 'var(--ochre)' }}
                  />
                  {spikeCount} annual spike month{spikeCount === 1 ? '' : 's'} ahead
                </>
              ) : (
                'Steady monthly outflow — no major renewal spikes'
              )}
            </span>
          )}
        </div>
      </div>

      {/* Custom quiet bar strip */}
      <div className="relative pt-3 pb-1">
        {/* Dashed average reference hairline */}
        <div
          className="pointer-events-none absolute right-0 left-0 border-t border-dashed border-[var(--hairline-strong)]"
          style={{ bottom: `calc(24px + ${avgHeightPct * 0.72}px)` }}
        />

        <div className="grid grid-cols-12 items-end gap-1.5 sm:gap-2.5">
          {forecast.map((m) => {
            const barPx = Math.max(4, Math.round((m.totalCents / maxCents) * 72))
            const isSelected = selectedMonthKey === m.monthKey
            const isHovered = hoveredKey === m.monthKey
            const barBg = m.isSpike
              ? 'var(--ochre)'
              : isSelected || isHovered
                ? 'var(--pine)'
                : 'color-mix(in srgb, var(--ink) 22%, transparent)'

            return (
              <button
                key={m.monthKey}
                type="button"
                onMouseEnter={() => setHoveredKey(m.monthKey)}
                onMouseLeave={() => setHoveredKey(null)}
                onFocus={() => setHoveredKey(m.monthKey)}
                onBlur={() => setHoveredKey(null)}
                onClick={() =>
                  onSelectMonth?.(selectedMonthKey === m.monthKey ? null : m.monthKey)
                }
                className="group flex flex-col items-center gap-1.5 focus:outline-none cursor-pointer"
                title={`${m.fullLabel}: ${formatMoney(m.totalCents, currency)}`}
              >
                <div className="flex h-[76px] w-full items-end justify-center">
                  <div
                    className="w-full max-w-[34px] rounded-t-[3px] transition-all duration-150"
                    style={{
                      height: `${barPx}px`,
                      backgroundColor: barBg,
                      opacity: activeKey && !isHovered && !isSelected ? 0.55 : 1,
                    }}
                  />
                </div>
                <span
                  className={`text-[10px] sm:text-[11px] tabular transition-colors ${
                    isSelected || isHovered
                      ? 'font-semibold text-[var(--ink)]'
                      : m.isSpike
                        ? 'font-medium text-[var(--ochre)]'
                        : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {m.label}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Inline breakdown when hovering or pinning a month */}
      {activeMonth && activeMonth.events.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--hairline)] pt-2.5 text-xs text-[var(--ink-secondary)]">
          {activeMonth.events.slice(0, 6).map((ev) => (
            <span key={`${ev.subscriptionId}-${ev.date}`} className="inline-flex items-center gap-1.5 tabular">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: ev.isAnnualOrInfrequent ? 'var(--ochre)' : 'var(--ink-muted)',
                }}
              />
              <span className="text-[var(--ink)]">{ev.name}</span>
              <span>{formatMoney(ev.amountCents, currency)}</span>
            </span>
          ))}
          {activeMonth.events.length > 6 && (
            <span className="text-[var(--ink-muted)]">
              +{activeMonth.events.length - 6} more
            </span>
          )}
        </div>
      )}
    </section>
  )
}
