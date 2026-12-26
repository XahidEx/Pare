import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Plus, Search, Sparkles, X } from 'lucide-react'
import { SERVICE_CATALOG, type CatalogService } from '@/lib/catalog'
import { formatMoney } from '@/lib/currencies'
import { formatDateDisplay, formatShortCycle } from '@/lib/ledger'
import { parseQuickAdd } from '@/lib/quick-add'
import { usePareApp } from './pare-context'
import { ServiceMark } from './ServiceMark'

interface QuickAddModalProps {
  open: boolean
  workspaceId: string
  defaultCurrency: string
  dateFormat: string
  onClose: () => void
  onOpenManualForm: (prefill?: Partial<CatalogService>) => void
}

export function QuickAddModal({
  open,
  workspaceId,
  defaultCurrency,
  dateFormat,
  onClose,
  onOpenManualForm,
}: QuickAddModalProps) {
  const { saveSubscription } = usePareApp()
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setError(null)
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  const parsed = useMemo(
    () => parseQuickAdd(query, defaultCurrency),
    [query, defaultCurrency],
  )

  const catalogMatches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return SERVICE_CATALOG.slice(0, 8)
    // Strip numbers/symbols so "netflix 17.99" still matches Netflix
    const nameToken = q.replace(/[$€£¥₹0-9.,/]+/g, ' ').trim()
    return SERVICE_CATALOG.filter((s) => {
      if (s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)) return true
      if (nameToken && s.name.toLowerCase().includes(nameToken)) return true
      if (s.aliases?.some((a) => a.toLowerCase().includes(nameToken || q))) return true
      return false
    }).slice(0, 7)
  }, [query])

  if (!open) return null

  async function handleSaveParsed() {
    if (!parsed.valid || saving) return
    setSaving(true)
    setError(null)
    try {
      await saveSubscription({
        workspaceId,
        name: parsed.name,
        category: parsed.category,
        status: parsed.status,
        amountCents: parsed.amountCents,
        currency: parsed.currency,
        billingCycle: parsed.billingCycle,
        splitCount: parsed.splitCount,
        nextRenewalDate: parsed.nextRenewalDate,
        trialEndsDate: parsed.trialEndsDate,
        autopay: true,
        cancelUrl: parsed.cancelUrl,
        websiteUrl: parsed.websiteUrl,
        accentColor: parsed.accentColor,
        iconSlug: parsed.iconSlug,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save subscription')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-3 pt-3 sm:px-4 sm:pt-[12vh]"
      style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick add subscription"
        className="flex max-h-[82dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[var(--hairline)] bg-[var(--sheet)] shadow-xl sm:max-h-[75dvh]"
      >
        <div className="flex items-center gap-3 border-b border-[var(--hairline)] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
              if (e.key === 'Enter' && parsed.valid) {
                e.preventDefault()
                void handleSaveParsed()
              }
            }}
            placeholder='Try "Netflix 17.99/mo on the 14th" or "Linear 10/mo trial 14d"'
            className="w-full bg-transparent text-[15px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--inset)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live natural-language parse preview */}
        {query.trim().length > 0 && parsed.valid && (
          <div className="border-b border-[var(--hairline)] bg-[var(--pine-soft)]/55 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ServiceMark
                  name={parsed.name}
                  websiteUrl={parsed.websiteUrl}
                  accentColor={parsed.accentColor}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-[var(--ink)]">
                      {parsed.name}
                    </span>
                    <span className="text-xs text-[var(--ink-secondary)]">
                      {parsed.category}
                    </span>
                    {parsed.status === 'trial' && (
                      <span className="rounded border border-[var(--ochre-border)] bg-[var(--ochre-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ochre)]">
                        Trial
                      </span>
                    )}
                    {parsed.splitCount > 1 && (
                      <span className="rounded border border-[var(--hairline)] bg-[var(--sheet)] px-1.5 py-0.5 text-[10px] text-[var(--ink-secondary)]">
                        Split {parsed.splitCount} ways
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--ink-secondary)] tabular">
                    <span className="font-medium text-[var(--ink)]">
                      {formatMoney(parsed.amountCents, parsed.currency)}
                      {formatShortCycle(parsed.billingCycle)}
                    </span>
                    <span>·</span>
                    <span>
                      {parsed.status === 'trial' ? 'Trial ends ' : 'Next due '}
                      {formatDateDisplay(parsed.nextRenewalDate, dateFormat)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveParsed()}
                className="pare-btn-primary shrink-0"
              >
                {saving ? 'Adding…' : 'Add'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {error && <p className="mt-2 text-xs text-[var(--rust)]">{error}</p>}
          </div>
        )}

        {/* Catalog suggestions */}
        <div className="flex-1 overflow-y-auto p-2">
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              {query.trim() ? 'Catalog matches' : 'Popular services (with direct cancel links)'}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
              <Sparkles className="h-3 w-3" />
              Type price + cycle to add instantly
            </span>
          </div>

          <div className="space-y-0.5">
            {catalogMatches.map((svc) => (
              <div
                key={svc.slug}
                className="flex items-center justify-between rounded-md px-2.5 py-2 hover:bg-[var(--hover)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onOpenManualForm(svc)
                  }}
                  className="flex flex-1 items-center gap-2.5 text-left cursor-pointer min-w-0"
                >
                  <ServiceMark
                    name={svc.name}
                    websiteUrl={svc.websiteUrl}
                    accentColor={svc.accentColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-[var(--ink)]">
                      {svc.name}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">{svc.category}</div>
                  </div>
                </button>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-[var(--ink-secondary)] tabular">
                    {formatMoney(svc.defaultAmountCents, svc.defaultCurrency)}
                    {formatShortCycle(svc.defaultCycle)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuery(
                        `${svc.name} ${(svc.defaultAmountCents / 100).toFixed(2)} ${svc.defaultCurrency}${formatShortCycle(svc.defaultCycle)}`,
                      )
                    }
                    className="rounded border border-[var(--hairline)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    Fill
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--hairline)] bg-[var(--paper)] px-4 py-2.5 text-xs text-[var(--ink-muted)]">
          <div className="hidden items-center gap-3 sm:flex">
            <span>
              <kbd className="pare-kbd mr-1">↵</kbd> Quick add
            </span>
            <span>
              <kbd className="pare-kbd mr-1">Esc</kbd> Close
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenManualForm(
                query.trim() ? { name: parsed.name || query.trim() } : undefined,
              )
            }}
            className="inline-flex items-center gap-1 font-medium text-[var(--ink)] hover:text-[var(--pine)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Full form (contracts, splits, notes)
          </button>
        </div>
      </div>
    </div>
  )
}
