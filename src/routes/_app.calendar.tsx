import { useEffect, useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Calendar as CalendarIcon, Check, ChevronLeft, ChevronRight, Copy } from 'lucide-react'
import { formatMoney } from '@/lib/currencies'
import { buildMonthlyForecast, todayIso } from '@/lib/ledger'
import { ServiceMark } from '@/components/ServiceMark'
import { usePareApp } from '@/components/pare-context'

export const Route = createFileRoute('/_app/calendar')({
  component: CalendarPage,
})

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function CalendarPage() {
  const { activeWorkspace, subscriptions, fxRates, displayCurrency, openEditDrawer } = usePareApp()
  const [monthOffset, setMonthOffset] = useState(0)
  const [copiedIcal, setCopiedIcal] = useState(false)

  const targetDate = useMemo(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1, 12, 0, 0)
  }, [monthOffset])

  const year = targetDate.getFullYear()
  const month = targetDate.getMonth()
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`
  const monthLabel = targetDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })

  const monthData = useMemo(() => {
    const forecast = buildMonthlyForecast(
      subscriptions,
      displayCurrency,
      fxRates,
      1,
      targetDate,
    )
    return forecast[0]
  }, [subscriptions, displayCurrency, fxRates, targetDate])

  const eventsByDay = useMemo(() => {
    const map = new Map<string, typeof monthData.events>()
    for (const ev of monthData?.events ?? []) {
      const list = map.get(ev.date) ?? []
      list.push(ev)
      map.set(ev.date, list)
    }
    return map
  }, [monthData])

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month, 1)
    // Monday-first grid (0 = Mon ... 6 = Sun)
    const startPad = (firstDay.getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const cells: ({ day: number; iso: string } | null)[] = []

    for (let i = 0; i < startPad; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        iso: `${monthKey}-${String(d).padStart(2, '0')}`,
      })
    }
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [year, month, monthKey])

  const [origin, setOrigin] = useState('')
  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const today = todayIso()
  const icalUrl = `${origin}/api/v1/calendar/${activeWorkspace.calendarToken}.ics`

  function handleCopyIcal() {
    void navigator.clipboard.writeText(icalUrl)
    setCopiedIcal(true)
    setTimeout(() => setCopiedIcal(false), 2000)
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hairline)] pb-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
            Renewal calendar
          </p>
          <div className="mt-1 flex items-baseline gap-3">
            <h1 className="font-serif-editorial text-3xl font-normal tracking-tight text-[var(--ink)]">
              {monthLabel}
            </h1>
            <span className="text-sm font-medium text-[var(--ink-secondary)] tabular">
              {formatMoney(monthData?.totalCents ?? 0, displayCurrency)} due
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-[var(--hairline)] bg-[var(--sheet)]">
            <button
              type="button"
              onClick={() => setMonthOffset((m) => m - 1)}
              className="px-2.5 py-1.5 text-[var(--ink-secondary)] hover:bg-[var(--hover)] hover:text-[var(--ink)] cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMonthOffset(0)}
              className="border-x border-[var(--hairline)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setMonthOffset((m) => m + 1)}
              className="px-2.5 py-1.5 text-[var(--ink-secondary)] hover:bg-[var(--hover)] hover:text-[var(--ink)] cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button type="button" onClick={handleCopyIcal} className="pare-btn-secondary text-xs">
            {copiedIcal ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--pine)]" />
                Copied iCal URL
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy iCal feed
              </>
            )}
          </button>
        </div>
      </header>

      {/* Calendar grid */}
      <div className="pare-sheet overflow-hidden">
        <div className="grid grid-cols-7 border-b border-[var(--hairline)] bg-[var(--paper)]/70">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-[var(--hairline)]">
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[96px] bg-[var(--paper)]/45 sm:min-h-[112px]"
                />
              )
            }

            const dayEvents = eventsByDay.get(cell.iso) ?? []
            const dayTotal = dayEvents.reduce((s, e) => s + e.amountCents, 0)
            const isToday = cell.iso === today

            return (
              <div
                key={cell.iso}
                className="flex min-h-[96px] flex-col p-2 sm:min-h-[112px] sm:p-2.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-xs tabular ${
                      isToday
                        ? 'bg-[var(--pine)] font-semibold text-white dark:text-[#0e1a15]'
                        : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {dayTotal > 0 && (
                    <span className="hidden text-[11px] font-medium text-[var(--ink-muted)] tabular sm:inline">
                      {formatMoney(dayTotal, displayCurrency, true)}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 space-y-1">
                  {dayEvents.map((ev) => {
                    const sub = subscriptions.find((s) => s.id === ev.subscriptionId)
                    return (
                      <button
                        key={`${ev.subscriptionId}-${ev.date}`}
                        type="button"
                        onClick={() => sub && openEditDrawer(sub)}
                        className={`flex w-full items-center justify-between gap-1 rounded px-1.5 py-1 text-left text-[11px] transition-colors cursor-pointer ${
                          ev.isAnnualOrInfrequent
                            ? 'border border-[var(--ochre-border)] bg-[var(--ochre-soft)] text-[var(--ochre)]'
                            : 'border border-[var(--hairline)] bg-[var(--paper)] text-[var(--ink)] hover:border-[var(--hairline-strong)]'
                        }`}
                      >
                        <span className="truncate font-medium">{ev.name}</span>
                        <span className="hidden shrink-0 tabular sm:inline">
                          {formatMoney(ev.amountCents, displayCurrency, true)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Month agenda summary list (great on mobile too) */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Scheduled in {monthLabel} ({monthData?.events.length ?? 0})
        </h2>
        {monthData && monthData.events.length > 0 ? (
          <div className="pare-sheet divide-y divide-[var(--hairline)]">
            {monthData.events.map((ev) => {
              const sub = subscriptions.find((s) => s.id === ev.subscriptionId)
              return (
                <button
                  key={`agenda-${ev.subscriptionId}-${ev.date}`}
                  type="button"
                  onClick={() => sub && openEditDrawer(sub)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--hover)] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ServiceMark name={ev.name} accentColor={sub?.accentColor} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[var(--ink)]">
                        {ev.name}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] tabular">{ev.date}</div>
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-[var(--ink)] tabular">
                    {formatMoney(ev.amountCents, displayCurrency)}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="pare-sheet flex items-center gap-2.5 px-4 py-6 text-sm text-[var(--ink-muted)]">
            <CalendarIcon className="h-4 w-4" />
            No renewals scheduled in {monthLabel}.
          </div>
        )}
      </section>
    </div>
  )
}
