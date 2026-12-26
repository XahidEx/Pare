import { useEffect, useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Calendar as CalendarIcon, Check, ChevronLeft, ChevronRight, Copy } from 'lucide-react'
import { formatMoney } from '@/lib/currencies'
import { buildMonthlyForecast, formatDateDisplay, todayIso } from '@/lib/ledger'
import { ServiceMark } from '@/components/ServiceMark'
import { usePareApp } from '@/components/pare-context'

export const Route = createFileRoute('/_app/calendar')({
  component: CalendarPage,
})

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEKDAYS_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function CalendarPage() {
  const { activeWorkspace, subscriptions, fxRates, displayCurrency, openEditDrawer } = usePareApp()
  const [monthOffset, setMonthOffset] = useState(0)
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null)
  const [copiedIcal, setCopiedIcal] = useState(false)

  const [origin, setOrigin] = useState('')
  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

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

  const today = todayIso()
  const icalUrl = `${origin}/api/v1/calendar/${activeWorkspace.calendarToken}.ics`

  function handleCopyIcal() {
    void navigator.clipboard.writeText(icalUrl)
    setCopiedIcal(true)
    setTimeout(() => setCopiedIcal(false), 2000)
  }

  const agendaEvents = useMemo(() => {
    if (!monthData) return []
    if (selectedDayIso) {
      return monthData.events.filter((ev) => ev.date === selectedDayIso)
    }
    return monthData.events
  }, [monthData, selectedDayIso])

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hairline)] pb-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
            Renewal calendar
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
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
              onClick={() => {
                setSelectedDayIso(null)
                setMonthOffset((m) => m - 1)
              }}
              className="px-2.5 py-2 text-[var(--ink-secondary)] hover:bg-[var(--hover)] hover:text-[var(--ink)] cursor-pointer sm:py-1.5"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDayIso(null)
                setMonthOffset(0)
              }}
              className="border-x border-[var(--hairline)] px-3 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer sm:py-1.5"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDayIso(null)
                setMonthOffset((m) => m + 1)
              }}
              className="px-2.5 py-2 text-[var(--ink-secondary)] hover:bg-[var(--hover)] hover:text-[var(--ink)] cursor-pointer sm:py-1.5"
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

      {/* Mobile compact dot calendar (< 640px) — clean like Apple Calendar on iOS */}
      <div className="pare-sheet overflow-hidden p-3 sm:hidden">
        <div className="grid grid-cols-7 pb-1.5 text-center">
          {WEEKDAYS_SHORT.map((d, i) => (
            <div
              key={`${d}-${i}`}
              className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]"
            >
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {calendarCells.map((cell, idx) => {
            if (!cell) return <div key={`m-empty-${idx}`} className="h-11" />
            const dayEvents = eventsByDay.get(cell.iso) ?? []
            const isToday = cell.iso === today
            const isSelected = selectedDayIso === cell.iso
            const hasSpike = dayEvents.some((e) => e.isAnnualOrInfrequent)

            return (
              <button
                key={`m-${cell.iso}`}
                type="button"
                onClick={() => setSelectedDayIso(isSelected ? null : cell.iso)}
                className={`flex h-11 flex-col items-center justify-center gap-1 rounded-lg transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--pine-soft)] ring-1 ring-[var(--pine-border)]'
                    : 'active:bg-[var(--hover)]'
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs tabular ${
                    isToday
                      ? 'bg-[var(--pine)] font-semibold text-[#f8f7f4] dark:text-[#0e1a15]'
                      : dayEvents.length > 0
                        ? 'font-semibold text-[var(--ink)]'
                        : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {cell.day}
                </span>
                <div className="flex h-1.5 items-center gap-0.5">
                  {dayEvents.slice(0, 3).map((ev) => (
                    <span
                      key={ev.subscriptionId}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor:
                          ev.isAnnualOrInfrequent || hasSpike ? 'var(--ochre)' : 'var(--pine)',
                      }}
                    />
                  ))}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Desktop full renewal calendar grid (>= 640px) */}
      <div className="pare-sheet hidden overflow-hidden sm:block">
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
                <div key={`empty-${idx}`} className="min-h-[112px] bg-[var(--paper)]/45" />
              )
            }

            const dayEvents = eventsByDay.get(cell.iso) ?? []
            const dayTotal = dayEvents.reduce((s, e) => s + e.amountCents, 0)
            const isToday = cell.iso === today

            return (
              <div key={cell.iso} className="flex min-h-[112px] flex-col p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-xs tabular ${
                      isToday
                        ? 'bg-[var(--pine)] font-semibold text-[#f8f7f4] dark:text-[#0e1a15]'
                        : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {dayTotal > 0 && (
                    <span className="text-[11px] font-medium text-[var(--ink-muted)] tabular">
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
                        <span className="shrink-0 tabular">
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

      {/* Month or selected-day agenda list */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {selectedDayIso
              ? `Due on ${formatDateDisplay(selectedDayIso, activeWorkspace.dateFormat)} (${agendaEvents.length})`
              : `Scheduled in ${monthLabel} (${agendaEvents.length})`}
          </h2>
          {selectedDayIso && (
            <button
              type="button"
              onClick={() => setSelectedDayIso(null)}
              className="text-xs font-medium text-[var(--pine)] cursor-pointer"
            >
              Show whole month
            </button>
          )}
        </div>

        {agendaEvents.length > 0 ? (
          <div className="pare-sheet divide-y divide-[var(--hairline)]">
            {agendaEvents.map((ev) => {
              const sub = subscriptions.find((s) => s.id === ev.subscriptionId)
              return (
                <button
                  key={`agenda-${ev.subscriptionId}-${ev.date}`}
                  type="button"
                  onClick={() => sub && openEditDrawer(sub)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--hover)] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ServiceMark
                      name={ev.name}
                      websiteUrl={sub?.websiteUrl || sub?.cancelUrl}
                      accentColor={sub?.accentColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[var(--ink)]">
                        {ev.name}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] tabular">
                        {formatDateDisplay(ev.date, activeWorkspace.dateFormat)}
                      </div>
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
            {selectedDayIso
              ? 'No renewals due on this day.'
              : `No renewals scheduled in ${monthLabel}.`}
          </div>
        )}
      </section>
    </div>
  )
}
