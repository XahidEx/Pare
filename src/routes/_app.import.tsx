import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Check, FileUp, ShieldCheck, Sparkles } from 'lucide-react'
import { formatMoney } from '@/lib/currencies'
import { formatCycleLabel, formatDateDisplay } from '@/lib/ledger'
import {
  SAMPLE_STATEMENT_CSV,
  detectRecurringFromStatement,
  type DetectedRecurringCharge,
} from '@/lib/statement-parser'
import { importSubscriptionsBatchFn } from '@/server/functions'
import { ServiceMark } from '@/components/ServiceMark'
import { usePareApp } from '@/components/pare-context'

export const Route = createFileRoute('/_app/import')({
  component: ImportPage,
})

function ImportPage() {
  const { activeWorkspace, refresh } = usePareApp()
  const navigate = useNavigate()

  const [fileName, setFileName] = useState<string | null>(null)
  const [totalRows, setTotalRows] = useState(0)
  const [candidates, setCandidates] = useState<DetectedRecurringCharge[]>([])
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [importing, setImporting] = useState(false)
  const [resultMessage, setResultMessage] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  function analyzeContent(text: string, label: string) {
    const res = detectRecurringFromStatement(text, activeWorkspace.defaultCurrency)
    setFileName(label)
    setTotalRows(res.totalRows)
    setCandidates(res.candidates)
    setSelected(new Set(res.candidates.map((c) => c.id)))
    setResultMessage(null)
  }

  async function handleFile(file: File) {
    const text = await file.text()
    analyzeContent(text, file.name)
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
    const chosen = candidates.filter((c) => selected.has(c.id))
    if (chosen.length === 0 || importing) return
    setImporting(true)
    try {
      const res = await importSubscriptionsBatchFn({
        data: {
          workspaceId: activeWorkspace.id,
          items: chosen.map((c) => ({
            name: c.suggestedName,
            category: c.category,
            amountCents: c.amountCents,
            currency: c.currency,
            billingCycle: c.billingCycle,
            nextRenewalDate: c.nextRenewalDate,
            cancelUrl: c.cancelUrl,
            websiteUrl: c.websiteUrl,
            accentColor: c.accentColor,
            iconSlug: c.iconSlug,
          })),
        },
      })
      await refresh()
      setResultMessage(`Imported ${res.importedCount} recurring charges into ${activeWorkspace.name}.`)
      setTimeout(() => {
        void navigate({ to: '/' })
      }, 900)
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="border-b border-[var(--hairline)] pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
          Local statement importer
        </p>
        <h1 className="mt-1 font-serif-editorial text-3xl font-normal tracking-tight text-[var(--ink)]">
          Find recurring charges from your bank CSV or OFX
        </h1>
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-[var(--ink-secondary)]">
          <ShieldCheck className="h-4 w-4 text-[var(--pine)] shrink-0" />
          Parsed entirely in your browser. No bank logins, no Plaid, no raw statement uploaded.
        </p>
      </header>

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
        className={`pare-sheet flex flex-col items-center justify-center border-dashed px-6 py-10 text-center transition-colors ${
          dragging ? 'border-[var(--pine)] bg-[var(--pine-soft)]/40' : ''
        }`}
      >
        <FileUp className="h-6 w-6 text-[var(--ink-muted)]" />
        <p className="mt-2.5 text-sm font-medium text-[var(--ink)]">
          Drop a bank or credit card export here
        </p>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Supports standard CSV (Date, Description, Amount) and OFX/QFX files.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <label className="pare-btn-primary cursor-pointer">
            Choose file
            <input
              type="file"
              accept=".csv,.ofx,.qfx,.txt"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleFile(file)
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => analyzeContent(SAMPLE_STATEMENT_CSV, 'sample-card-statement.csv')}
            className="pare-btn-secondary"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Try with sample statement
          </button>
        </div>
      </div>

      {resultMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--pine-border)] bg-[var(--pine-soft)] px-4 py-3 text-sm font-medium text-[var(--pine)]">
          <Check className="h-4 w-4" />
          {resultMessage}
        </div>
      )}

      {fileName && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[var(--ink-secondary)] tabular">
              Scanned <strong className="text-[var(--ink)]">{totalRows}</strong> charges from{' '}
              <span className="font-mono-ledger">{fileName}</span> — detected{' '}
              <strong className="text-[var(--ink)]">{candidates.length}</strong> recurring
              subscriptions.
            </div>
            {candidates.length > 0 && (
              <button
                type="button"
                disabled={selected.size === 0 || importing}
                onClick={() => void handleImportSelected()}
                className="pare-btn-primary"
              >
                {importing
                  ? 'Importing…'
                  : `Import ${selected.size} selected into ${activeWorkspace.name}`}
              </button>
            )}
          </div>

          {candidates.length > 0 ? (
            <div className="pare-sheet overflow-hidden">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--hairline)] bg-[var(--paper)]/70 text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <th className="w-9 py-2.5 pl-4" />
                    <th className="py-2.5 px-3">Detected service</th>
                    <th className="py-2.5 px-3">Pattern</th>
                    <th className="hidden py-2.5 px-3 sm:table-cell">Predicted next due</th>
                    <th className="py-2.5 pl-3 pr-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {candidates.map((c) => {
                    const checked = selected.has(c.id)
                    return (
                      <tr
                        key={c.id}
                        onClick={() => toggleRow(c.id)}
                        className="hover:bg-[var(--hover)] cursor-pointer"
                      >
                        <td
                          className="py-3 pl-4"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRow(c.id)}
                            className="h-3.5 w-3.5 accent-[var(--pine)] cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <ServiceMark name={c.suggestedName} accentColor={c.accentColor} size="sm" />
                            <div>
                              <div className="text-[13px] font-medium text-[var(--ink)]">
                                {c.suggestedName}
                              </div>
                              <div className="font-mono-ledger text-[11px] text-[var(--ink-muted)]">
                                {c.merchant}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[var(--ink-secondary)] tabular">
                          {formatCycleLabel(c.billingCycle)} · {c.occurrences}× seen
                        </td>
                        <td className="hidden py-3 px-3 text-[var(--ink-secondary)] tabular sm:table-cell">
                          {formatDateDisplay(c.nextRenewalDate, activeWorkspace.dateFormat)}
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right font-semibold text-[var(--ink)] tabular">
                          {formatMoney(c.amountCents, c.currency)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="pare-sheet px-5 py-8 text-center text-sm text-[var(--ink-muted)]">
              No repeating charges detected in this file. Try exporting 3+ months of transactions.
            </div>
          )}
        </section>
      )}
    </div>
  )
}
