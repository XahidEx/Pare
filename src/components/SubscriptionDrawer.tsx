import { useEffect, useState } from 'react'
import { ExternalLink, History, Trash2, X } from 'lucide-react'
import type {
  BillingCycle,
  PriceHistoryRow,
  SubscriptionRow,
  SubscriptionStatus,
} from '@/db/schema'
import { CATEGORIES, type CatalogService } from '@/lib/catalog'
import { CURRENCIES, formatMoney } from '@/lib/currencies'
import { addDaysIso, formatDateDisplay, todayIso } from '@/lib/ledger'
import { usePareApp } from './pare-context'
import { ServiceMark } from './ServiceMark'

interface SubscriptionDrawerProps {
  open: boolean
  workspaceId: string
  defaultCurrency: string
  dateFormat: string
  subscription: SubscriptionRow | null
  history: PriceHistoryRow[]
  prefill?: Partial<CatalogService> | null
  onClose: () => void
}

export function SubscriptionDrawer({
  open,
  workspaceId,
  defaultCurrency,
  dateFormat,
  subscription,
  history,
  prefill,
  onClose,
}: SubscriptionDrawerProps) {
  const { saveSubscription, removeSubscription } = usePareApp()
  const isEditing = Boolean(subscription)

  const [name, setName] = useState('')
  const [plan, setPlan] = useState('')
  const [category, setCategory] = useState<string>('Software')
  const [status, setStatus] = useState<SubscriptionStatus>('active')
  const [amountInput, setAmountInput] = useState('9.99')
  const [currency, setCurrency] = useState(defaultCurrency)
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly')
  const [cycleDays, setCycleDays] = useState('30')
  const [splitCount, setSplitCount] = useState('1')
  const [nextRenewalDate, setNextRenewalDate] = useState(addDaysIso(todayIso(), 14))
  const [trialEndsDate, setTrialEndsDate] = useState('')
  const [minimumTermEndDate, setMinimumTermEndDate] = useState('')
  const [cancellationNoticeDays, setCancellationNoticeDays] = useState('')
  const [autopay, setAutopay] = useState(true)
  const [cancelUrl, setCancelUrl] = useState('')
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [accentColor, setAccentColor] = useState('')
  const [customerNumber, setCustomerNumber] = useState('')
  const [contractNumber, setContractNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [priceChangeNote, setPriceChangeNote] = useState('')

  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setConfirmDelete(false)
    setPriceChangeNote('')

    if (subscription) {
      setName(subscription.name)
      setPlan(subscription.plan ?? '')
      setCategory(subscription.category)
      setStatus(subscription.status)
      setAmountInput((subscription.amountCents / 100).toFixed(2))
      setCurrency(subscription.currency)
      setBillingCycle(subscription.billingCycle)
      setCycleDays(String(subscription.cycleDays ?? 30))
      setSplitCount(String(subscription.splitCount ?? 1))
      setNextRenewalDate(subscription.nextRenewalDate)
      setTrialEndsDate(subscription.trialEndsDate ?? '')
      setMinimumTermEndDate(subscription.minimumTermEndDate ?? '')
      setCancellationNoticeDays(
        subscription.cancellationNoticeDays !== null
          ? String(subscription.cancellationNoticeDays)
          : '',
      )
      setAutopay(subscription.autopay)
      setCancelUrl(subscription.cancelUrl ?? '')
      setWebsiteUrl(subscription.websiteUrl ?? '')
      setAccentColor(subscription.accentColor ?? '')
      setCustomerNumber(subscription.customerNumber ?? '')
      setContractNumber(subscription.contractNumber ?? '')
      setNotes(subscription.notes ?? '')
    } else {
      setName(prefill?.name ?? '')
      setPlan('')
      setCategory(prefill?.category ?? 'Software')
      setStatus('active')
      setAmountInput(
        prefill?.defaultAmountCents ? (prefill.defaultAmountCents / 100).toFixed(2) : '',
      )
      setCurrency(prefill?.defaultCurrency ?? defaultCurrency)
      setBillingCycle(prefill?.defaultCycle ?? 'monthly')
      setCycleDays('30')
      setSplitCount('1')
      setNextRenewalDate(addDaysIso(todayIso(), 14))
      setTrialEndsDate('')
      setMinimumTermEndDate('')
      setCancellationNoticeDays('')
      setAutopay(true)
      setCancelUrl(prefill?.cancelUrl ?? '')
      setWebsiteUrl(prefill?.websiteUrl ?? '')
      setAccentColor(prefill?.accentColor ?? '')
      setCustomerNumber('')
      setContractNumber('')
      setNotes('')
    }
  }, [open, subscription, prefill, defaultCurrency])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const parsedCents = Math.round(Number(amountInput.replace(',', '.')) * 100)
  const priceChanged =
    isEditing &&
    subscription &&
    Number.isFinite(parsedCents) &&
    (parsedCents !== subscription.amountCents || currency !== subscription.currency)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Enter a service name.')
      return
    }
    if (!Number.isFinite(parsedCents) || parsedCents < 0) {
      setError('Enter a valid amount.')
      return
    }

    setSaving(true)
    setError(null)
    try {
      const payload = {
        workspaceId,
        name: name.trim(),
        plan: plan.trim() || null,
        category,
        status,
        amountCents: parsedCents,
        currency,
        billingCycle,
        cycleDays: billingCycle === 'custom' ? Math.max(1, Number(cycleDays) || 30) : null,
        splitCount: Math.max(1, Math.min(20, Number(splitCount) || 1)),
        nextRenewalDate,
        trialEndsDate: trialEndsDate || null,
        minimumTermEndDate: minimumTermEndDate || null,
        cancellationNoticeDays:
          cancellationNoticeDays.trim() !== '' ? Math.max(0, Number(cancellationNoticeDays)) : null,
        autopay,
        cancelUrl: cancelUrl.trim() || null,
        websiteUrl: websiteUrl.trim() || null,
        accentColor: accentColor.trim() || null,
        customerNumber: customerNumber.trim() || null,
        contractNumber: contractNumber.trim() || null,
        notes: notes.trim() || null,
        priceChangeNote: priceChangeNote.trim() || null,
      }

      await saveSubscription(payload, subscription?.id)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save subscription')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!subscription || saving) return
    setSaving(true)
    try {
      await removeSubscription(subscription.id)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
      setSaving(false)
    }
  }

  const sortedHistory = [...history].sort((a, b) =>
    b.effectiveDate.localeCompare(a.effectiveDate),
  )

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? `Edit ${subscription?.name}` : 'New subscription'}
        className="flex h-[100dvh] w-full max-w-[490px] flex-col border-l border-[var(--hairline)] bg-[var(--sheet)] shadow-2xl"
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b border-[var(--hairline)] px-4 py-3.5 sm:px-5 sm:py-4"
          style={{ paddingTop: 'max(0.875rem, env(safe-area-inset-top, 0px))' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <ServiceMark
              name={name || 'New'}
              websiteUrl={websiteUrl || cancelUrl}
              accentColor={accentColor || null}
              size="md"
            />
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold text-[var(--ink)]">
                {isEditing ? subscription?.name : 'Add subscription'}
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                {isEditing
                  ? 'Edits to price automatically log to history'
                  : 'Track renewals, splits, and cancellation deadlines'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {subscription?.cancelUrl && (
              <a
                href={subscription.cancelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="pare-btn-ghost text-xs text-[var(--rust)]"
                title="Open direct cancellation page"
              >
                Cancel page
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1.5 text-[var(--ink-muted)] hover:bg-[var(--inset)] hover:text-[var(--ink)] cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
            {error && (
              <div className="rounded-md border border-[var(--rust-border)] bg-[var(--rust-soft)] px-3 py-2 text-xs text-[var(--rust)]">
                {error}
              </div>
            )}

            {/* Status segmented bar */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                Status
              </label>
              <div className="grid grid-cols-4 gap-1 rounded-md border border-[var(--hairline)] bg-[var(--paper)] p-1">
                {(['active', 'trial', 'paused', 'cancelled'] as SubscriptionStatus[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`rounded py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                      status === s
                        ? 'bg-[var(--sheet)] text-[var(--ink)] shadow-xs border border-[var(--hairline)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Name + Plan */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Service name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Netflix, Fastmail, Gym…"
                  className="pare-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Plan / Tier
                </label>
                <input
                  value={plan}
                  onChange={(e) => setPlan(e.target.value)}
                  placeholder="Standard, Pro, Family…"
                  className="pare-input"
                />
              </div>
            </div>

            {/* Price + Currency + Cycle */}
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-5">
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Billed price
                </label>
                <input
                  required
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="14.99"
                  className="pare-input tabular"
                />
              </div>
              <div className="col-span-3">
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="pare-input"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-4">
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Cadence
                </label>
                <select
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                  className="pare-input"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="semiannual">Every 6 mos</option>
                  <option value="yearly">Yearly</option>
                  <option value="custom">Custom days</option>
                </select>
              </div>
            </div>

            {billingCycle === 'custom' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Repeat every (days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1095}
                  value={cycleDays}
                  onChange={(e) => setCycleDays(e.target.value)}
                  className="pare-input tabular"
                />
              </div>
            )}

            {priceChanged && (
              <div className="rounded-md border border-[var(--pine-border)] bg-[var(--pine-soft)] px-3 py-2.5">
                <label className="mb-1 block text-xs font-medium text-[var(--pine)]">
                  Price changed — add a note for your price history (optional)
                </label>
                <input
                  value={priceChangeNote}
                  onChange={(e) => setPriceChangeNote(e.target.value)}
                  placeholder='e.g. "Annual price increase" or "Downgraded tier"'
                  className="pare-input text-xs"
                />
              </div>
            )}

            {/* Category + Split */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="pare-input"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  {category && !(CATEGORIES as readonly string[]).includes(category) && (
                    <option value={category}>{category}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Shared split
                </label>
                <select
                  value={splitCount}
                  onChange={(e) => setSplitCount(e.target.value)}
                  className="pare-input"
                >
                  <option value="1">Just me (100%)</option>
                  <option value="2">Split 2 ways (50%)</option>
                  <option value="3">Split 3 ways (33%)</option>
                  <option value="4">Split 4 ways (25%)</option>
                  <option value="5">Split 5 ways (20%)</option>
                  <option value="6">Split 6 ways (17%)</option>
                </select>
              </div>
            </div>

            {/* Renewal & Contract Dates */}
            <div className="space-y-3 border-t border-[var(--hairline)] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Schedule & Notice
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Next renewal date
                  </label>
                  <input
                    required
                    type="date"
                    value={nextRenewalDate}
                    onChange={(e) => setNextRenewalDate(e.target.value)}
                    className="pare-input tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Trial ends (optional)
                  </label>
                  <input
                    type="date"
                    value={trialEndsDate}
                    onChange={(e) => setTrialEndsDate(e.target.value)}
                    className="pare-input tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Minimum term ends
                  </label>
                  <input
                    type="date"
                    value={minimumTermEndDate}
                    onChange={(e) => setMinimumTermEndDate(e.target.value)}
                    className="pare-input tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Cancel notice (days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={cancellationNoticeDays}
                    onChange={(e) => setCancellationNoticeDays(e.target.value)}
                    placeholder="e.g. 14 or 30"
                    className="pare-input tabular"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs text-[var(--ink-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autopay}
                  onChange={(e) => setAutopay(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--pine)]"
                />
                Renews automatically (autopay enabled)
              </label>
            </div>

            {/* Links & Contract Metadata */}
            <div className="space-y-3 border-t border-[var(--hairline)] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Website, Cancellation & Reference
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Website URL (used for icon)
                  </label>
                  <input
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="pare-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Direct cancellation URL
                  </label>
                  <input
                    type="url"
                    value={cancelUrl}
                    onChange={(e) => setCancelUrl(e.target.value)}
                    placeholder="https://example.com/cancel"
                    className="pare-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Customer #
                  </label>
                  <input
                    value={customerNumber}
                    onChange={(e) => setCustomerNumber(e.target.value)}
                    placeholder="Optional"
                    className="pare-input font-mono-ledger text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Contract #
                  </label>
                  <input
                    value={contractNumber}
                    onChange={(e) => setContractNumber(e.target.value)}
                    placeholder="Optional"
                    className="pare-input font-mono-ledger text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Card used, who shares the plan, promo expiry…"
                  className="pare-input resize-none"
                />
              </div>
            </div>

            {/* Price History Timeline (Pare differentiator!) */}
            {isEditing && sortedHistory.length > 0 && (
              <div className="space-y-2.5 border-t border-[var(--hairline)] pt-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  <History className="h-3.5 w-3.5" />
                  Price history ({sortedHistory.length})
                </div>
                <ol className="space-y-2 border-l border-[var(--hairline-strong)] pl-3.5 ml-1.5">
                  {sortedHistory.map((row, idx) => {
                    const older = sortedHistory[idx + 1]
                    const pct =
                      older && older.amountCents > 0
                        ? Math.round(((row.amountCents - older.amountCents) / older.amountCents) * 100)
                        : null
                    return (
                      <li key={row.id} className="relative text-xs">
                        <span className="absolute -left-[18px] top-1.5 h-2 w-2 rounded-full border border-[var(--hairline-strong)] bg-[var(--sheet)]" />
                        <div className="flex items-baseline justify-between gap-2 tabular">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--ink)]">
                              {formatMoney(row.amountCents, row.currency)}
                            </span>
                            {pct !== null && pct !== 0 && (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  pct > 0
                                    ? 'bg-[var(--rust-soft)] text-[var(--rust)]'
                                    : 'bg-[var(--pine-soft)] text-[var(--pine)]'
                                }`}
                              >
                                {pct > 0 ? `+${pct}%` : `${pct}%`}
                              </span>
                            )}
                          </div>
                          <span className="text-[var(--ink-muted)]">
                            {formatDateDisplay(row.effectiveDate, dateFormat)}
                          </span>
                        </div>
                        {row.note && (
                          <p className="mt-0.5 text-[var(--ink-secondary)]">{row.note}</p>
                        )}
                      </li>
                    )
                  })}
                </ol>
              </div>
            )}
          </div>

          {/* Footer with iOS safe-area bottom inset */}
          <div
            className="flex items-center justify-between border-t border-[var(--hairline)] bg-[var(--paper)] px-4 pt-3.5 sm:px-5"
            style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom, 0px))' }}
          >
            {isEditing ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={saving}
                    className="rounded-md bg-[var(--rust)] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="pare-btn-ghost text-xs"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="pare-btn-ghost text-xs text-[var(--rust)] hover:bg-[var(--rust-soft)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="pare-btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="pare-btn-primary">
                {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Add to ledger'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
