import { useEffect, useMemo, useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowUpRight,
  ExternalLink,
  Plus,
  Scissors,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react'
import type { SubscriptionStatus } from '@/db/schema'
import { CATEGORIES } from '@/lib/catalog'
import { CURRENCIES, convertCents, formatMoney } from '@/lib/currencies'
import {
  computeLedgerSummary,
  computePriceDelta,
  daysUntil,
  effectiveShareCents,
  formatCycleLabel,
  formatDateDisplay,
  formatShortCycle,
  monthlyEquivalentCents,
  parseIsoDate,
} from '@/lib/ledger'
import { seedDemoDataFn } from '@/server/functions'
import { CadenceStrip } from '@/components/CadenceStrip'
import { ServiceMark } from '@/components/ServiceMark'
import { usePareApp } from '@/components/pare-context'

export const Route = createFileRoute('/_app/')({
  component: LedgerPage,
})

type StatusFilter = 'all' | SubscriptionStatus
type SortKey = 'renewal' | 'cost_desc' | 'name' | 'hike'

function LedgerPage() {
  const {
    activeWorkspace,
    subscriptions,
    historyBySubId,
    fxRates,
    displayCurrency,
    setDisplayCurrency,
    referenceToday,
    bulkSetStatus,
    refresh,
    openQuickAdd,
    openEditDrawer,
  } = usePareApp()

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<SortKey>('renewal')
  const [search, setSearch] = useState('')
  const [pinnedMonth, setPinnedMonth] = useState<string | null>(null)
  const [whatIfMode, setWhatIfMode] = useState(false)
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set())
  const [busyBulk, setBusyBulk] = useState(false)
  const [seeding, setSeeding] = useState(false)

  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')

      if (!typing && e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (!typing && e.key.toLowerCase() === 'w' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        setWhatIfMode((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const referenceDate = useMemo(() => parseIsoDate(referenceToday), [referenceToday])

  const summary = useMemo(
    () =>
      computeLedgerSummary(
        subscriptions,
        displayCurrency,
        fxRates,
        excludedIds,
        referenceDate,
      ),
    [subscriptions, displayCurrency, fxRates, excludedIds, referenceDate],
  )

  const pinnedSubIds = useMemo(() => {
    if (!pinnedMonth) return null
    const month = summary.forecast.find((m) => m.monthKey === pinnedMonth)
    if (!month) return null
    return new Set(month.events.map((e) => e.subscriptionId))
  }, [pinnedMonth, summary.forecast])

  const filteredSubs = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = subscriptions.filter((sub) => {
      if (statusFilter !== 'all' && sub.status !== statusFilter) return false
      if (categoryFilter !== 'all' && sub.category !== categoryFilter) return false
      if (pinnedSubIds && !pinnedSubIds.has(sub.id)) return false
      if (q) {
        const hay = `${sub.name} ${sub.plan ?? ''} ${sub.category} ${sub.notes ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      if (sortBy === 'cost_desc') {
        return (
          monthlyEquivalentCents(b, displayCurrency, fxRates) -
          monthlyEquivalentCents(a, displayCurrency, fxRates)
        )
      }
      if (sortBy === 'hike') {
        const da = computePriceDelta(historyBySubId[a.id] ?? [])?.percentChange ?? -999
        const db = computePriceDelta(historyBySubId[b.id] ?? [])?.percentChange ?? -999
        return db - da
      }
      // Default: active/trial upcoming first, then paused, then cancelled
      const rank = (s: SubscriptionStatus) =>
        s === 'trial' ? 0 : s === 'active' ? 1 : s === 'paused' ? 2 : 3
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status)
      return a.nextRenewalDate.localeCompare(b.nextRenewalDate)
    })
  }, [
    subscriptions,
    statusFilter,
    categoryFilter,
    pinnedSubIds,
    search,
    sortBy,
    displayCurrency,
    fxRates,
    historyBySubId,
  ])

  function toggleExcluded(id: string) {
    setExcludedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleCancelSelected() {
    if (excludedIds.size === 0 || busyBulk) return
    setBusyBulk(true)
    try {
      await bulkSetStatus(Array.from(excludedIds), 'cancelled')
      setExcludedIds(new Set())
      setWhatIfMode(false)
    } finally {
      setBusyBulk(false)
    }
  }

  async function handleSeedSample() {
    if (seeding) return
    setSeeding(true)
    try {
      await seedDemoDataFn({ data: { workspaceId: activeWorkspace.id } })
      await refresh()
    } finally {
      setSeeding(false)
    }
  }

  const activeCategories = useMemo(() => {
    const set = new Set(subscriptions.map((s) => s.category))
    const builtIn = CATEGORIES.filter((c) => set.has(c))
    const custom = Array.from(set)
      .filter((c) => !(CATEGORIES as readonly string[]).includes(c))
      .sort()
    return [...builtIn, ...custom]
  }, [subscriptions])

  if (subscriptions.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <p className="font-mono-ledger text-xs uppercase tracking-widest text-[var(--ink-muted)]">
          {activeWorkspace.name} ledger
        </p>
        <h1 className="mt-2 font-serif-editorial text-4xl font-normal tracking-tight text-[var(--ink)]">
          A clean sheet.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
          Add your first recurring bill with natural language (try{' '}
          <span className="font-mono-ledger text-xs text-[var(--ink)]">
            Netflix 17.99/mo on the 14th
          </span>
          ), import a bank CSV statement, or load sample subscriptions to explore Pare.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={openQuickAdd} className="pare-btn-primary">
            <Plus className="h-4 w-4" />
            Add subscription
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedSample()}
            className="pare-btn-secondary"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {seeding ? 'Loading samples…' : 'Load sample ledger'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Calm editorial summary header (flat hierarchy, no KPI card soup) */}
      <header className="flex flex-col gap-5 border-b border-[var(--hairline)] pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              Monthly commitment · {activeWorkspace.name}
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <h1 className="font-serif-editorial text-[42px] leading-none font-normal tracking-tight text-[var(--ink)] tabular">
                {formatMoney(summary.monthlyCommitmentCents, displayCurrency)}
              </h1>
              <span className="text-sm text-[var(--ink-muted)]">/ month</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (whatIfMode) setExcludedIds(new Set())
                setWhatIfMode((v) => !v)
              }}
              className={
                whatIfMode || excludedIds.size > 0
                  ? 'inline-flex items-center gap-1.5 rounded-md border border-[var(--pine-border)] bg-[var(--pine-soft)] px-3 py-1.5 text-xs font-medium text-[var(--pine)] cursor-pointer'
                  : 'pare-btn-secondary text-xs'
              }
              title="Simulate cancelling subscriptions (shortcut: W)"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>What-if pare</span>
              <kbd className="pare-kbd ml-0.5 hidden md:inline-flex">W</kbd>
            </button>

            <select
              aria-label="Display currency"
              value={displayCurrency}
              onChange={(e) => setDisplayCurrency(e.target.value)}
              className="rounded-md border border-[var(--hairline)] bg-[var(--sheet)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--hairline-strong)] focus:outline-none cursor-pointer tabular"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Hairline secondary ledger figures */}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 pt-1 sm:grid-cols-4">
          <div>
            <dt className="text-xs text-[var(--ink-muted)]">Annual run rate</dt>
            <dd className="mt-0.5 text-[15px] font-semibold text-[var(--ink)] tabular">
              {formatMoney(summary.annualRunRateCents, displayCurrency)}
              <span className="ml-1 text-xs font-normal text-[var(--ink-muted)]">/yr</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--ink-muted)]">Monthly sinking fund</dt>
            <dd className="mt-0.5 text-[15px] font-semibold text-[var(--ink)] tabular">
              {formatMoney(summary.sinkingFundMonthlyCents, displayCurrency)}
              <span className="ml-1 text-xs font-normal text-[var(--ink-muted)]">
                for annual bills
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--ink-muted)]">Due next 7 days</dt>
            <dd className="mt-0.5 text-[15px] font-semibold text-[var(--ink)] tabular">
              {formatMoney(summary.dueNext7DaysCents, displayCurrency)}
              <span className="ml-1.5 text-xs font-normal text-[var(--ink-muted)]">
                · {summary.dueNext7DaysCount} due
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--ink-muted)]">Active services</dt>
            <dd className="mt-0.5 text-[15px] font-semibold text-[var(--ink)] tabular">
              {summary.counts.active + summary.counts.trial}
              {summary.counts.trial > 0 && (
                <span className="ml-1.5 text-xs font-normal text-[var(--ochre)]">
                  ({summary.counts.trial} trial)
                </span>
              )}
            </dd>
          </div>
        </dl>
      </header>

      {/* What-If Simulator inline bar */}
      {(whatIfMode || excludedIds.size > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--pine-border)] bg-[var(--pine-soft)] px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5 text-[var(--pine)]">
            <Scissors className="h-4 w-4 shrink-0" />
            {excludedIds.size > 0 ? (
              <span className="tabular">
                Paring <strong>{excludedIds.size}</strong> selected subscription
                {excludedIds.size === 1 ? '' : 's'} frees up{' '}
                <strong>
                  {formatMoney(summary.whatIfSavingsMonthlyCents, displayCurrency)}/mo
                </strong>{' '}
                (
                <strong>
                  {formatMoney(summary.whatIfSavingsAnnualCents, displayCurrency)}/yr
                </strong>
                ).
              </span>
            ) : (
              <span>
                Check subscriptions below to preview how much you&apos;d save before cancelling.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {excludedIds.size > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setExcludedIds(new Set())}
                  className="pare-btn-ghost text-xs text-[var(--pine)]"
                >
                  Reset
                </button>
                <button
                  type="button"
                  disabled={busyBulk}
                  onClick={() => void handleCancelSelected()}
                  className="pare-btn-primary text-xs"
                >
                  {busyBulk ? 'Updating…' : `Mark ${excludedIds.size} cancelled`}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Urgent Trials & Cancel Notice Deadlines strip */}
      {summary.urgentActions.length > 0 && (
        <div className="space-y-1.5">
          {summary.urgentActions.map((item) => {
            const isTrial = item.kind === 'trial_ending'
            const sub = subscriptions.find((s) => s.id === item.subscriptionId)
            return (
              <div
                key={`${item.kind}-${item.subscriptionId}`}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs ${
                  isTrial
                    ? 'border-[var(--ochre-border)] bg-[var(--ochre-soft)] text-[var(--ochre)]'
                    : 'border-[var(--rust-border)] bg-[var(--rust-soft)] text-[var(--rust)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular">
                    <strong className="font-semibold">{item.name}</strong>{' '}
                    {isTrial
                      ? `trial converts in ${item.daysLeft <= 0 ? 'today' : `${item.daysLeft}d`} (${formatMoney(item.amountCents, item.currency)})`
                      : `cancellation notice deadline in ${item.daysLeft === 0 ? 'today' : `${item.daysLeft}d`} (${formatDateDisplay(item.date, activeWorkspace.dateFormat)})`}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {sub && (
                    <button
                      type="button"
                      onClick={() => openEditDrawer(sub)}
                      className="font-medium underline underline-offset-2 cursor-pointer"
                    >
                      Inspect
                    </button>
                  )}
                  {item.cancelUrl && (
                    <a
                      href={item.cancelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
                    >
                      Cancel page
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Quiet 12-Month Cadence Strip */}
      <CadenceStrip
        forecast={summary.forecast}
        currency={displayCurrency}
        selectedMonthKey={pinnedMonth}
        onSelectMonth={setPinnedMonth}
      />

      {/* Filter & search controls — swipeable tabs + clean 2-row mobile layout */}
      <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="no-scrollbar -mx-4 flex items-center gap-1 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {(
            [
              ['all', `All (${summary.counts.total})`, true],
              ['active', `Active (${summary.counts.active})`, true],
              ['trial', `Trials (${summary.counts.trial})`, summary.counts.trial > 0 || statusFilter === 'trial'],
              ['paused', `Paused (${summary.counts.paused})`, summary.counts.paused > 0 || statusFilter === 'paused'],
              [
                'cancelled',
                `Cancelled (${summary.counts.cancelled})`,
                summary.counts.cancelled > 0 || statusFilter === 'cancelled',
              ],
            ] as [StatusFilter, string, boolean][]
          )
            .filter(([, , visible]) => visible)
            .map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer tabular sm:py-1 ${
                statusFilter === key
                  ? 'bg-[var(--ink)] text-[var(--paper)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--inset)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          ))}

          {pinnedMonth && (
            <button
              type="button"
              onClick={() => setPinnedMonth(null)}
              className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--pine-border)] bg-[var(--pine-soft)] px-2 py-1 text-xs font-medium text-[var(--pine)] cursor-pointer"
            >
              Month: {pinnedMonth}
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <div className="relative col-span-2 sm:col-span-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter subscriptions…"
              className="h-9 w-full rounded-md border border-[var(--hairline)] bg-[var(--sheet)] pl-8 pr-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--pine)] focus:outline-none sm:h-8 sm:w-48"
            />
          </div>

          <div className="inline-flex h-9 w-full items-center rounded-md border border-[var(--hairline)] bg-[var(--sheet)] px-2.5 text-xs text-[var(--ink-secondary)] sm:h-8 sm:w-auto">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full bg-transparent text-xs text-[var(--ink-secondary)] focus:outline-none cursor-pointer sm:w-auto"
            >
              <option value="all">All categories</option>
              {activeCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex h-9 w-full items-center gap-2 rounded-md border border-[var(--hairline)] bg-[var(--sheet)] px-2.5 text-xs text-[var(--ink-secondary)] sm:h-8 sm:w-auto">
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
            <select
              aria-label="Sort subscriptions"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="w-full bg-transparent text-xs text-[var(--ink)] focus:outline-none cursor-pointer sm:w-auto"
            >
              <option value="renewal">Next due</option>
              <option value="cost_desc">Highest cost</option>
              <option value="hike">Biggest price hike</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Mobile stacked ledger cards (< 640px) — zero horizontal scrolling */}
      <div className="pare-sheet divide-y divide-[var(--hairline)] overflow-hidden sm:hidden">
        {filteredSubs.map((sub) => {
          const isExcluded = excludedIds.has(sub.id)
          const isInactive = sub.status === 'paused' || sub.status === 'cancelled'
          const shareCents = effectiveShareCents(sub)
          const monthlyCents = monthlyEquivalentCents(sub, displayCurrency, fxRates)
          const dLeft = daysUntil(sub.nextRenewalDate, referenceToday)
          const delta = computePriceDelta(historyBySubId[sub.id] ?? [])

          return (
            <div
              key={`mob-${sub.id}`}
              onClick={() => {
                if (whatIfMode && !isInactive) toggleExcluded(sub.id)
                else openEditDrawer(sub)
              }}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 active:bg-[var(--hover)] cursor-pointer ${
                isExcluded ? 'bg-[var(--pine-soft)]/50 opacity-60 line-through' : ''
              } ${isInactive ? 'opacity-60' : ''}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {whatIfMode && (
                  <input
                    type="checkbox"
                    disabled={isInactive}
                    checked={isExcluded}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleExcluded(sub.id)}
                    aria-label={`Simulate cancelling ${sub.name}`}
                    className="h-4 w-4 shrink-0 accent-[var(--pine)]"
                  />
                )}
                <ServiceMark name={sub.name} websiteUrl={sub.websiteUrl || sub.cancelUrl} accentColor={sub.accentColor} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[14px] font-medium text-[var(--ink)]">
                      {sub.name}
                    </span>
                    {sub.status === 'trial' && (
                      <span className="rounded border border-[var(--ochre-border)] bg-[var(--ochre-soft)] px-1.5 text-[10px] font-medium text-[var(--ochre)]">
                        Trial
                      </span>
                    )}
                    {sub.splitCount > 1 && (
                      <span className="rounded border border-[var(--hairline)] bg-[var(--paper)] px-1.5 text-[10px] text-[var(--ink-secondary)] tabular">
                        1/{sub.splitCount}
                      </span>
                    )}
                    {delta && delta.percentChange > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded border border-[var(--rust-border)] bg-[var(--rust-soft)] px-1 text-[10px] font-medium text-[var(--rust)] tabular">
                        +{delta.percentChange}%
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--ink-muted)] tabular">
                    {isInactive
                      ? sub.status === 'paused'
                        ? 'Paused'
                        : 'Cancelled'
                      : `${formatDateDisplay(sub.nextRenewalDate, activeWorkspace.dateFormat)} · ${
                          dLeft === 0
                            ? 'Due today'
                            : dLeft < 0
                              ? `${Math.abs(dLeft)}d ago`
                              : `in ${dLeft}d`
                        }`}
                  </div>
                </div>
              </div>

              <div className="shrink-0 text-right tabular">
                <div className="text-[14px] font-semibold text-[var(--ink)]">
                  {formatMoney(monthlyCents, displayCurrency)}
                  <span className="text-[11px] font-normal text-[var(--ink-muted)]">/mo</span>
                </div>
                {(sub.billingCycle !== 'monthly' ||
                  sub.currency !== displayCurrency ||
                  sub.splitCount > 1) && (
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    {formatMoney(shareCents, sub.currency)}
                    {formatShortCycle(sub.billingCycle, sub.cycleDays)}
                  </div>
                )}
              </div>
            </div>
          )
        })}
        {filteredSubs.length === 0 && (
          <div className="py-10 text-center text-sm text-[var(--ink-muted)]">
            No subscriptions match the current filters.
          </div>
        )}
      </div>

      {/* Crisp Hairline Ledger Table (tablet & desktop) */}
      <div className="pare-sheet hidden overflow-hidden sm:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--hairline)] bg-[var(--paper)]/70 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                {whatIfMode && <th className="w-9 py-2.5 pl-4 pr-1" />}
                <th className={`py-2.5 ${whatIfMode ? 'pl-1' : 'pl-4'} pr-3`}>Service</th>
                <th className="hidden py-2.5 px-3 sm:table-cell">Category</th>
                <th className="py-2.5 px-3">Next due</th>
                <th className="hidden py-2.5 px-3 md:table-cell">Cadence</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Your cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {filteredSubs.map((sub) => {
                const isExcluded = excludedIds.has(sub.id)
                const isInactive = sub.status === 'paused' || sub.status === 'cancelled'
                const shareCents = effectiveShareCents(sub)
                const monthlyCents = monthlyEquivalentCents(sub, displayCurrency, fxRates)
                const billedConverted = convertCents(
                  shareCents,
                  sub.currency,
                  displayCurrency,
                  fxRates,
                )
                const dLeft = daysUntil(sub.nextRenewalDate, referenceToday)
                const delta = computePriceDelta(historyBySubId[sub.id] ?? [])

                return (
                  <tr
                    key={sub.id}
                    onClick={() => {
                      if (whatIfMode && !isInactive) {
                        toggleExcluded(sub.id)
                      } else {
                        openEditDrawer(sub)
                      }
                    }}
                    className={`group transition-colors cursor-pointer ${
                      isExcluded
                        ? 'bg-[var(--pine-soft)]/50 opacity-60 line-through'
                        : 'hover:bg-[var(--hover)]'
                    } ${isInactive ? 'opacity-60' : ''}`}
                  >
                    {whatIfMode && (
                      <td
                        className="py-3 pl-4 pr-1 align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          disabled={isInactive}
                          checked={isExcluded}
                          onChange={() => toggleExcluded(sub.id)}
                          aria-label={`Simulate cancelling ${sub.name}`}
                          className="h-3.5 w-3.5 accent-[var(--pine)] cursor-pointer"
                        />
                      </td>
                    )}

                    <td className={`py-3 ${whatIfMode ? 'pl-1' : 'pl-4'} pr-3 align-middle`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <ServiceMark name={sub.name} websiteUrl={sub.websiteUrl || sub.cancelUrl} accentColor={sub.accentColor} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-[14px] font-medium text-[var(--ink)]">
                              {sub.name}
                            </span>
                            {sub.status === 'trial' && (
                              <span className="rounded border border-[var(--ochre-border)] bg-[var(--ochre-soft)] px-1.5 py-0.2 text-[10px] font-medium text-[var(--ochre)]">
                                Trial
                              </span>
                            )}
                            {sub.status === 'paused' && (
                              <span className="rounded border border-[var(--hairline)] bg-[var(--inset)] px-1.5 py-0.2 text-[10px] text-[var(--ink-secondary)]">
                                Paused
                              </span>
                            )}
                            {sub.status === 'cancelled' && (
                              <span className="rounded border border-[var(--hairline)] bg-[var(--inset)] px-1.5 py-0.2 text-[10px] text-[var(--ink-muted)]">
                                Cancelled
                              </span>
                            )}
                            {sub.splitCount > 1 && (
                              <span className="rounded border border-[var(--hairline)] bg-[var(--paper)] px-1.5 py-0.2 text-[10px] text-[var(--ink-secondary)] tabular">
                                1/{sub.splitCount} share
                              </span>
                            )}
                            {delta && delta.percentChange > 0 && (
                              <span
                                title={`Previously ${formatMoney(delta.previousAmountCents, sub.currency)}`}
                                className="inline-flex items-center gap-0.5 rounded border border-[var(--rust-border)] bg-[var(--rust-soft)] px-1.5 py-0.2 text-[10px] font-medium text-[var(--rust)] tabular"
                              >
                                <ArrowUpRight className="h-2.5 w-2.5" />+{delta.percentChange}%
                              </span>
                            )}
                          </div>
                          {sub.plan && (
                            <p className="truncate text-xs text-[var(--ink-muted)]">{sub.plan}</p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="hidden py-3 px-3 align-middle text-xs text-[var(--ink-secondary)] sm:table-cell">
                      {sub.category}
                    </td>

                    <td className="py-3 px-3 align-middle tabular">
                      {isInactive ? (
                        <span className="text-xs text-[var(--ink-muted)]">—</span>
                      ) : (
                        <div>
                          <div className="text-[13px] text-[var(--ink)]">
                            {formatDateDisplay(sub.nextRenewalDate, activeWorkspace.dateFormat)}
                          </div>
                          <div
                            className={`text-[11px] ${
                              dLeft <= 3
                                ? 'font-medium text-[var(--ochre)]'
                                : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            {dLeft === 0
                              ? 'Due today'
                              : dLeft < 0
                                ? `${Math.abs(dLeft)}d ago`
                                : `in ${dLeft}d`}
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="hidden py-3 px-3 align-middle text-xs text-[var(--ink-secondary)] md:table-cell">
                      {formatCycleLabel(sub.billingCycle, sub.cycleDays)}
                    </td>

                    <td className="py-3 pl-3 pr-4 align-middle text-right tabular">
                      <div className="text-[14px] font-semibold text-[var(--ink)]">
                        {formatMoney(monthlyCents, displayCurrency)}
                        <span className="text-xs font-normal text-[var(--ink-muted)]">/mo</span>
                      </div>
                      {(sub.billingCycle !== 'monthly' ||
                        sub.currency !== displayCurrency ||
                        sub.splitCount > 1) && (
                        <div className="text-[11px] text-[var(--ink-muted)]">
                          {formatMoney(shareCents, sub.currency)}
                          {formatShortCycle(sub.billingCycle, sub.cycleDays)}
                          {sub.currency !== displayCurrency && (
                            <span> ({formatMoney(billedConverted, displayCurrency)})</span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}

              {filteredSubs.length === 0 && (
                <tr>
                  <td
                    colSpan={whatIfMode ? 6 : 5}
                    className="py-10 text-center text-sm text-[var(--ink-muted)]"
                  >
                    No subscriptions match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Subtle keyboard legend footer (desktop only — hidden on touch devices) */}
      <footer className="hidden items-center justify-between gap-2 pt-1 text-xs text-[var(--ink-muted)] md:flex">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            <kbd className="pare-kbd mr-1">N</kbd> Add
          </span>
          <span>
            <kbd className="pare-kbd mr-1">/</kbd> Filter
          </span>
          <span>
            <kbd className="pare-kbd mr-1">W</kbd> What-if pare
          </span>
        </div>
        <span>Click any row to inspect price history or cancel details.</span>
      </footer>
    </div>
  )
}
