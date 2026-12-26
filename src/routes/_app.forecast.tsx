import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { convertCents, formatMoney } from '@/lib/currencies'
import {
  computeLedgerSummary,
  computePriceDelta,
  effectiveShareCents,
  formatCycleLabel,
  formatDateDisplay,
  isSinkingFundCandidate,
  monthlyEquivalentCents,
  parseIsoDate,
} from '@/lib/ledger'
import { CadenceStrip } from '@/components/CadenceStrip'
import { CategoryBar } from '@/components/CategoryBar'
import { ServiceMark } from '@/components/ServiceMark'
import { usePareApp } from '@/components/pare-context'

export const Route = createFileRoute('/_app/forecast')({
  component: ForecastPage,
})

function ForecastPage() {
  const {
    activeWorkspace,
    subscriptions,
    historyBySubId,
    fxRates,
    displayCurrency,
    referenceToday,
    openEditDrawer,
  } = usePareApp()

  const summary = useMemo(
    () =>
      computeLedgerSummary(
        subscriptions,
        displayCurrency,
        fxRates,
        new Set(),
        parseIsoDate(referenceToday),
      ),
    [subscriptions, displayCurrency, fxRates, referenceToday],
  )

  const sinkingFundSubs = useMemo(
    () =>
      subscriptions
        .filter(
          (s) => (s.status === 'active' || s.status === 'trial') && isSinkingFundCandidate(s),
        )
        .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate)),
    [subscriptions],
  )

  const priceHikes = useMemo(() => {
    return subscriptions
      .map((sub) => {
        const delta = computePriceDelta(historyBySubId[sub.id] ?? [])
        return delta ? { sub, delta } : null
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.delta.percentChange - a.delta.percentChange)
  }, [subscriptions, historyBySubId])

  return (
    <div className="space-y-8">
      <header className="border-b border-[var(--hairline)] pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
          Forecast & sinking fund
        </p>
        <h1 className="mt-1 font-serif-editorial text-3xl font-normal tracking-tight text-[var(--ink)]">
          Plan ahead for annual spikes
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Set aside{' '}
          <strong className="font-semibold text-[var(--ink)] tabular">
            {formatMoney(summary.sinkingFundMonthlyCents, displayCurrency)}/mo
          </strong>{' '}
          to smoothly cover quarterly and annual renewals without surprise card hits.
        </p>
      </header>

      <CadenceStrip forecast={summary.forecast} currency={displayCurrency} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {/* Sinking fund schedule */}
        <section className="pare-sheet p-5">
          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--hairline)]">
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink)]">
                Annual & quarterly sinking fund
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Non-monthly renewals broken down into a monthly reserve
              </p>
            </div>
            <span className="text-sm font-semibold text-[var(--pine)] tabular">
              {formatMoney(summary.sinkingFundMonthlyCents, displayCurrency)}/mo
            </span>
          </div>

          {sinkingFundSubs.length > 0 ? (
            <div className="divide-y divide-[var(--hairline)]">
              {sinkingFundSubs.map((sub) => {
                const monthlyReserve = monthlyEquivalentCents(sub, displayCurrency, fxRates)
                const billedConverted = convertCents(
                  effectiveShareCents(sub),
                  sub.currency,
                  displayCurrency,
                  fxRates,
                )
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => openEditDrawer(sub)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-[var(--hover)] -mx-2 px-2 rounded cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ServiceMark name={sub.name} websiteUrl={sub.websiteUrl || sub.cancelUrl} accentColor={sub.accentColor} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-[var(--ink)]">
                          {sub.name}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] tabular">
                          {formatCycleLabel(sub.billingCycle, sub.cycleDays)} · hits{' '}
                          {formatDateDisplay(sub.nextRenewalDate, activeWorkspace.dateFormat)} (
                          {formatMoney(billedConverted, displayCurrency)})
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 text-[13px] font-semibold text-[var(--ink)] tabular">
                      {formatMoney(monthlyReserve, displayCurrency)}/mo
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="py-6 text-xs text-[var(--ink-muted)]">
              All your active subscriptions are billed monthly—no sinking fund needed.
            </p>
          )}
        </section>

        {/* Category breakdown */}
        <section className="pare-sheet p-5">
          <div className="pb-4 border-b border-[var(--hairline)] mb-4">
            <h2 className="text-sm font-semibold text-[var(--ink)]">Where it goes</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Normalized monthly share across active categories
            </p>
          </div>
          <CategoryBar categories={summary.categories} currency={displayCurrency} />
        </section>
      </div>

      {/* Price hike audit */}
      <section className="pare-sheet p-5">
        <div className="pb-3 border-b border-[var(--hairline)]">
          <h2 className="text-sm font-semibold text-[var(--ink)]">Recorded price changes</h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Tracked automatically every time you update a subscription&apos;s billed price
          </p>
        </div>

        {priceHikes.length > 0 ? (
          <div className="divide-y divide-[var(--hairline)]">
            {priceHikes.map(({ sub, delta }) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => openEditDrawer(sub)}
                className="flex w-full flex-wrap items-center justify-between gap-3 py-3 text-left hover:bg-[var(--hover)] -mx-2 px-2 rounded cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <ServiceMark name={sub.name} websiteUrl={sub.websiteUrl || sub.cancelUrl} accentColor={sub.accentColor} size="sm" />
                  <div>
                    <div className="text-[13px] font-medium text-[var(--ink)]">{sub.name}</div>
                    <div className="text-xs text-[var(--ink-muted)] tabular">
                      Changed {formatDateDisplay(delta.effectiveDate, activeWorkspace.dateFormat)} ·{' '}
                      {delta.historyCount} recorded prices
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 tabular">
                  <span className="text-xs text-[var(--ink-muted)]">
                    {formatMoney(delta.previousAmountCents, sub.currency)} →{' '}
                    <strong className="font-semibold text-[var(--ink)]">
                      {formatMoney(delta.currentAmountCents, sub.currency)}
                    </strong>
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 rounded px-2 py-0.5 text-xs font-medium ${
                      delta.percentChange > 0
                        ? 'bg-[var(--rust-soft)] text-[var(--rust)]'
                        : 'bg-[var(--pine-soft)] text-[var(--pine)]'
                    }`}
                  >
                    {delta.percentChange > 0 && <ArrowUpRight className="h-3 w-3" />}
                    {delta.percentChange > 0 ? `+${delta.percentChange}%` : `${delta.percentChange}%`}
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="py-6 text-xs text-[var(--ink-muted)]">
            No price changes logged yet. Whenever a service raises its price and you edit it in
            Pare, the hike is preserved here.
          </p>
        )}
      </section>

      {/* Month-by-month ledger: compact stacked rows on mobile, crisp table on desktop */}
      <section className="pare-sheet overflow-hidden">
        <div className="border-b border-[var(--hairline)] px-4 py-3.5 sm:px-5">
          <h2 className="text-sm font-semibold text-[var(--ink)]">12-month cash-flow schedule</h2>
        </div>

        {/* Mobile stacked schedule (< 640px) */}
        <div className="divide-y divide-[var(--hairline)] sm:hidden">
          {summary.forecast.map((m) => {
            const bigOnes = m.events.filter((e) => e.isAnnualOrInfrequent)
            return (
              <div key={`mob-${m.monthKey}`} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium text-[var(--ink)] tabular">
                      {m.fullLabel}
                    </span>
                    {m.isSpike && (
                      <span className="rounded border border-[var(--ochre-border)] bg-[var(--ochre-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ochre)]">
                        Spike
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                    {bigOnes.length > 0
                      ? bigOnes
                          .map(
                            (e) =>
                              `${e.name} (${formatMoney(e.amountCents, displayCurrency, true)})`,
                          )
                          .join(', ')
                      : `${m.events.length} renewal${m.events.length === 1 ? '' : 's'} · baseline`}
                  </p>
                </div>
                <span className="shrink-0 text-[13px] font-semibold text-[var(--ink)] tabular">
                  {formatMoney(m.totalCents, displayCurrency)}
                </span>
              </div>
            )
          })}
        </div>

        {/* Desktop schedule table (>= 640px) */}
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--hairline)] bg-[var(--paper)]/70 text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 pl-5 pr-3">Month</th>
                <th className="py-2.5 px-3">Renewals</th>
                <th className="py-2.5 px-3">Notable annual / quarterly charges</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Total cash out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {summary.forecast.map((m) => {
                const bigOnes = m.events.filter((e) => e.isAnnualOrInfrequent)
                return (
                  <tr key={m.monthKey} className="hover:bg-[var(--hover)]">
                    <td className="whitespace-nowrap py-3 pl-5 pr-3 font-medium text-[var(--ink)] tabular">
                      {m.fullLabel}
                      {m.isSpike && (
                        <span className="ml-2 rounded border border-[var(--ochre-border)] bg-[var(--ochre-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ochre)]">
                          Spike
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-secondary)] tabular">
                      {m.events.length}
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-secondary)]">
                      {bigOnes.length > 0
                        ? bigOnes
                            .map(
                              (e) =>
                                `${e.name} (${formatMoney(e.amountCents, displayCurrency, true)})`,
                            )
                            .join(', ')
                        : 'Monthly baseline only'}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-semibold text-[var(--ink)] tabular">
                      {formatMoney(m.totalCents, displayCurrency)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
