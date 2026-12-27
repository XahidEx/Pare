import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check, ClipboardPaste, FileJson, FileText, FileUp, ShieldCheck } from 'lucide-react'
import type { BillingCycle, SubscriptionStatus } from '@/db/schema'
import { formatMoney } from '@/lib/currencies'
import { parseSubscriptionJsonExport } from '@/lib/json-import'
import { formatCycleLabel, formatDateDisplay } from '@/lib/ledger'
import {
  SAMPLE_STATEMENT_CSV,
  detectRecurringFromStatement,
} from '@/lib/statement-parser'
import { importSubscriptionsBatchFn } from '@/server/functions'
import { ServiceMark } from '@/components/ServiceMark'
import { usePareApp } from '@/components/pare-context'

interface PreviewImportItem {
  id: string
  name: string
  subtitle: string | null
  plan: string | null
  category: string
  status: SubscriptionStatus
  amountCents: number
  currency: string
  billingCycle: BillingCycle
  cycleDays: number | null
  splitCount: number
  nextRenewalDate: string
  startedDate: string | null
  trialEndsDate: string | null
  minimumTermEndDate: string | null
  cancellationNoticeDays: number | null
  autopay: boolean
  cancelUrl: string | null
  websiteUrl: string | null
  accentColor: string | null
  iconSlug: string | null
  customerNumber: string | null
  contractNumber: string | null
  notes: string | null
  detailBadge: string
}

export function ImportPanel() {
  const { activeWorkspace, basePath, importBatch, refresh } = usePareApp()
  const navigate = useNavigate()

  const [mode, setMode] = useState<'json' | 'statement'>('json')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pastedJson, setPastedJson] = useState('')

  const [sourceSummary, setSourceSummary] = useState<string | null>(null)
  const [sourceLabel, setSourceLabel] = useState<string>('Imported')
  const [items, setItems] = useState<PreviewImportItem[]>([])
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultMessage, setResultMessage] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  function analyzeText(text: string, fileName: string) {
    setError(null)
    setResultMessage(null)

    const trimmed = text.trim()
    const isJson =
      fileName.toLowerCase().endsWith('.json') ||
      trimmed.startsWith('{') ||
      trimmed.startsWith('[')

    if (isJson) {
      try {
        const res = parseSubscriptionJsonExport(trimmed, activeWorkspace.defaultCurrency)
        const formatTitle = res.source === 'pare' ? 'Pare JSON' : 'JSON'

        const mapped: PreviewImportItem[] = res.items.map((it) => ({
          id: it.id,
          name: it.name,
          subtitle: it.plan || it.category,
          plan: it.plan,
          category: it.category,
          status: it.status,
          amountCents: it.amountCents,
          currency: it.currency,
          billingCycle: it.billingCycle,
          cycleDays: it.cycleDays,
          splitCount: it.splitCount,
          nextRenewalDate: it.nextRenewalDate,
          startedDate: it.startedDate,
          trialEndsDate: it.trialEndsDate,
          minimumTermEndDate: it.minimumTermEndDate,
          cancellationNoticeDays: it.cancellationNoticeDays,
          autopay: it.autopay,
          cancelUrl: it.cancelUrl,
          websiteUrl: it.websiteUrl,
          accentColor: it.accentColor,
          iconSlug: it.iconSlug,
          customerNumber: it.customerNumber,
          contractNumber: it.contractNumber,
          notes: it.notes,
          detailBadge: `${formatCycleLabel(it.billingCycle, it.cycleDays)} · ${it.status}`,
        }))

        setMode('json')
        setSourceLabel(`Imported from ${formatTitle}`)
        setSourceSummary(
          `Parsed ${mapped.length} subscription${mapped.length === 1 ? '' : 's'} from ${formatTitle} (${fileName}).`,
        )
        setItems(mapped)
        setSelected(new Set(mapped.map((m) => m.id)))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid JSON file')
        setItems([])
      }
      return
    }

    const res = detectRecurringFromStatement(text, activeWorkspace.defaultCurrency)
    const mapped: PreviewImportItem[] = res.candidates.map((c) => ({
      id: c.id,
      name: c.suggestedName,
      subtitle: c.merchant,
      plan: null,
      category: c.category,
      status: 'active',
      amountCents: c.amountCents,
      currency: c.currency,
      billingCycle: c.billingCycle,
      cycleDays: null,
      splitCount: 1,
      nextRenewalDate: c.nextRenewalDate,
      startedDate: null,
      trialEndsDate: null,
      minimumTermEndDate: null,
      cancellationNoticeDays: null,
      autopay: true,
      cancelUrl: c.cancelUrl,
      websiteUrl: c.websiteUrl,
      accentColor: c.accentColor,
      iconSlug: c.iconSlug,
      customerNumber: null,
      contractNumber: null,
      notes: 'Imported from bank statement.',
      detailBadge: `${formatCycleLabel(c.billingCycle)} · ${c.occurrences}× seen`,
    }))

    setMode('statement')
    setSourceLabel('Imported from statement')
    setSourceSummary(
      `Scanned ${res.totalRows} charges from ${fileName} and detected ${mapped.length} recurring subscription${mapped.length === 1 ? '' : 's'}.`,
    )
    setItems(mapped)
    setSelected(new Set(mapped.map((m) => m.id)))
  }

  async function handleFile(file: File) {
    const text = await file.text()
    analyzeText(text, file.name)
  }

  function toggleRow(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleImportSelected() {
    const chosen = items.filter((c) => selected.has(c.id))
    if (chosen.length === 0 || importing) return
    setImporting(true)
    setError(null)
    try {
      const payloadItems = chosen.map((c) => ({
        name: c.name,
        plan: c.plan,
        category: c.category,
        status: c.status,
        amountCents: c.amountCents,
        currency: c.currency,
        billingCycle: c.billingCycle,
        cycleDays: c.cycleDays,
        splitCount: c.splitCount,
        nextRenewalDate: c.nextRenewalDate,
        startedDate: c.startedDate,
        trialEndsDate: c.trialEndsDate,
        minimumTermEndDate: c.minimumTermEndDate,
        cancellationNoticeDays: c.cancellationNoticeDays,
        autopay: c.autopay,
        cancelUrl: c.cancelUrl,
        websiteUrl: c.websiteUrl,
        accentColor: c.accentColor,
        iconSlug: c.iconSlug,
        customerNumber: c.customerNumber,
        contractNumber: c.contractNumber,
        notes: c.notes,
      }))

      const res = importBatch
        ? await importBatch(payloadItems, sourceLabel)
        : await importSubscriptionsBatchFn({
            data: {
              workspaceId: activeWorkspace.id,
              sourceLabel,
              items: payloadItems,
            },
          })

      if (!importBatch) {
        await refresh()
      }
      setResultMessage(
        `Imported ${res.importedCount} subscription${res.importedCount === 1 ? '' : 's'} into ${activeWorkspace.name}.`,
      )
      setTimeout(() => {
        void navigate({ to: basePath === '/demo' ? '/demo' : '/' })
      }, 800)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setImporting(false)
    }
  }

  return (
    <section id="import" className="pare-sheet space-y-4 p-5 scroll-mt-20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <FileUp className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink)]">Import subscriptions</h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--pine)]" />
              Parsed locally in your browser. Only rows you confirm are saved to{' '}
              {activeWorkspace.name}.
            </p>
          </div>
        </div>

        {/* Source mode segmented toggle */}
        <div className="pare-segmented">
          <button
            type="button"
            onClick={() => setMode('json')}
            className={`pare-segmented-item ${mode === 'json' ? 'pare-segmented-item-active' : ''}`}
          >
            <FileJson className="h-3.5 w-3.5" />
            JSON export
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('statement')
              setPasteOpen(false)
            }}
            className={`pare-segmented-item ${mode === 'statement' ? 'pare-segmented-item-active' : ''}`}
          >
            <FileUp className="h-3.5 w-3.5" />
            Bank CSV / OFX
          </button>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const file = e.dataTransfer.files?.[0]
          if (file) void handleFile(file)
        }}
        className={`flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--hairline-strong)] bg-[var(--paper)]/60 px-6 py-7 text-center transition-colors ${
          dragging ? 'border-[var(--pine)] bg-[var(--pine-soft)]/40' : ''
        }`}
      >
        {mode === 'json' ? (
          <FileJson className="h-5 w-5 text-[var(--ink-muted)]" />
        ) : (
          <FileUp className="h-5 w-5 text-[var(--ink-muted)]" />
        )}
        <p className="mt-2 text-sm font-medium text-[var(--ink)]">
          {mode === 'json'
            ? 'Drop a Pare or JSON subscription export here'
            : 'Drop a bank or credit card CSV / OFX statement here'}
        </p>
        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
          {mode === 'json'
            ? 'Preserves renewal dates, currencies, categories, splits, notes, and billing cycles.'
            : 'Detects repeating monthly, quarterly, and annual charges automatically.'}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <label className="pare-btn-primary pare-btn-sm cursor-pointer">
            Choose file
            <input
              type="file"
              accept=".json,.csv,.ofx,.qfx,.txt"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleFile(file)
              }}
            />
          </label>
          {mode === 'json' ? (
            <button
              type="button"
              onClick={() => setPasteOpen((v) => !v)}
              className="pare-btn-secondary pare-btn-sm"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              {pasteOpen ? 'Hide paste box' : 'Paste JSON'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => analyzeText(SAMPLE_STATEMENT_CSV, 'sample-card-statement.csv')}
              className="pare-btn-secondary pare-btn-sm"
            >
              <FileText className="h-3.5 w-3.5" />
              Load sample CSV
            </button>
          )}
        </div>
      </div>

      {/* Direct JSON paste box */}
      {pasteOpen && (
        <div className="space-y-3 rounded-lg border border-[var(--hairline)] bg-[var(--paper)] p-4">
          <label className="block text-xs font-medium text-[var(--ink-secondary)]">
            Paste JSON export
          </label>
          <textarea
            rows={5}
            value={pastedJson}
            onChange={(e) => setPastedJson(e.target.value)}
            placeholder='{"subscriptions": [{"name": "Netflix", "amount": 17.99, "currency": "USD", "billingCycle": "monthly"}]}'
            className="pare-input font-mono-ledger text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPastedJson('')
                setPasteOpen(false)
              }}
              className="pare-btn-ghost pare-btn-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!pastedJson.trim()}
              onClick={() => analyzeText(pastedJson, 'pasted.json')}
              className="pare-btn-primary pare-btn-sm"
            >
              Preview rows
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-[var(--rust-border)] bg-[var(--rust-soft)] px-3.5 py-2.5 text-xs text-[var(--rust)]">
          {error}
        </div>
      )}

      {resultMessage && (
        <div className="flex items-center gap-2 rounded-md border border-[var(--pine-border)] bg-[var(--pine-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--pine)]">
          <Check className="h-3.5 w-3.5" />
          {resultMessage}
        </div>
      )}

      {sourceSummary && (
        <div className="space-y-3 border-t border-[var(--hairline)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--ink-secondary)] tabular">{sourceSummary}</p>
            {items.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelected(
                      selected.size === items.length
                        ? new Set()
                        : new Set(items.map((i) => i.id)),
                    )
                  }
                  className="pare-btn-ghost pare-btn-sm"
                >
                  {selected.size === items.length ? 'Deselect all' : 'Select all'}
                </button>
                <button
                  type="button"
                  disabled={selected.size === 0 || importing}
                  onClick={() => void handleImportSelected()}
                  className="pare-btn-primary pare-btn-sm"
                >
                  {importing
                    ? 'Importing…'
                    : `Import ${selected.size} into ${activeWorkspace.name}`}
                </button>
              </div>
            )}
          </div>

          {items.length > 0 ? (
            <>
              {/* Mobile preview list */}
              <div className="divide-y divide-[var(--hairline)] overflow-hidden rounded-lg border border-[var(--hairline)] sm:hidden">
                {items.map((c) => {
                  const checked = selected.has(c.id)
                  return (
                    <div
                      key={`mob-${c.id}`}
                      onClick={() => toggleRow(c.id)}
                      className="flex items-center justify-between gap-3 px-3.5 py-3 active:bg-[var(--hover)] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleRow(c.id)}
                          className="h-4 w-4 shrink-0 accent-[var(--pine)]"
                        />
                        <ServiceMark
                          name={c.name}
                          websiteUrl={c.websiteUrl || c.cancelUrl}
                          accentColor={c.accentColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-[var(--ink)]">
                            {c.name}
                          </div>
                          <div className="truncate text-[11px] text-[var(--ink-muted)] capitalize tabular">
                            {c.category} · {c.detailBadge}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular">
                        <div className="text-[13px] font-semibold text-[var(--ink)]">
                          {formatMoney(c.amountCents, c.currency)}
                        </div>
                        <div className="text-[10px] text-[var(--ink-muted)]">
                          {formatDateDisplay(c.nextRenewalDate, activeWorkspace.dateFormat)}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop preview table */}
              <div className="hidden overflow-hidden rounded-lg border border-[var(--hairline)] sm:block">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--hairline)] bg-[var(--paper)]/70 text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                        <th className="w-9 py-2.5 pl-4" />
                        <th className="py-2.5 px-3">Service</th>
                        <th className="py-2.5 px-3">Schedule</th>
                        <th className="py-2.5 px-3">Next renewal</th>
                        <th className="py-2.5 pl-3 pr-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hairline)]">
                      {items.map((c) => {
                        const checked = selected.has(c.id)
                        return (
                          <tr
                            key={c.id}
                            onClick={() => toggleRow(c.id)}
                            className="hover:bg-[var(--hover)] cursor-pointer"
                          >
                            <td className="py-2.5 pl-4" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleRow(c.id)}
                                className="h-3.5 w-3.5 accent-[var(--pine)] cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5">
                                <ServiceMark
                                  name={c.name}
                                  websiteUrl={c.websiteUrl || c.cancelUrl}
                                  accentColor={c.accentColor}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="text-[13px] font-medium text-[var(--ink)]">
                                    {c.name}
                                  </div>
                                  <div className="truncate text-[11px] text-[var(--ink-muted)]">
                                    {c.category}
                                    {c.plan ? ` · ${c.plan}` : ''}
                                    {c.notes ? ` · ${c.notes}` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-[var(--ink-secondary)] capitalize tabular">
                              {c.detailBadge}
                            </td>
                            <td className="py-2.5 px-3 text-[var(--ink-secondary)] tabular">
                              {formatDateDisplay(c.nextRenewalDate, activeWorkspace.dateFormat)}
                            </td>
                            <td className="py-2.5 pl-3 pr-4 text-right font-semibold text-[var(--ink)] tabular">
                              {formatMoney(c.amountCents, c.currency)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-[var(--hairline)] px-4 py-6 text-center text-xs text-[var(--ink-muted)]">
              No repeating charges detected in this file.
            </div>
          )}
        </div>
      )}
    </section>
  )
}
