import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Bell, Check, Database, KeyRound, Plus, Trash2, Users } from 'lucide-react'
import { CURRENCIES } from '@/lib/currencies'
import { ImportPanel } from '@/components/ImportPanel'
import { usePareApp } from '@/components/pare-context'

export const Route = createFileRoute('/demo/settings')({
  component: DemoSettingsPage,
})

function DemoSettingsPage() {
  const {
    activeWorkspace,
    workspaces,
    selectWorkspace,
    updateWorkspace,
    createWorkspace,
    clearWorkspace,
  } = usePareApp()

  const [wsName, setWsName] = useState(activeWorkspace.name)
  const [wsCurrency, setWsCurrency] = useState(activeWorkspace.defaultCurrency)
  const [wsDateFormat, setWsDateFormat] = useState(activeWorkspace.dateFormat)
  const [wsSaved, setWsSaved] = useState(false)
  const [newWsName, setNewWsName] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  useEffect(() => {
    setWsName(activeWorkspace.name)
    setWsCurrency(activeWorkspace.defaultCurrency)
    setWsDateFormat(activeWorkspace.dateFormat)
  }, [activeWorkspace])

  async function handleSaveWorkspace(e: React.FormEvent) {
    e.preventDefault()
    if (!updateWorkspace) return
    await updateWorkspace({
      name: wsName,
      defaultCurrency: wsCurrency,
      dateFormat: wsDateFormat,
    })
    setWsSaved(true)
    setTimeout(() => setWsSaved(false), 1800)
  }

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault()
    if (!newWsName.trim() || !createWorkspace) return
    await createWorkspace(newWsName.trim())
    setNewWsName('')
  }

  return (
    <div className="space-y-8">
      <header className="border-b border-[var(--hairline)] pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
          Demo settings
        </p>
        <h1 className="mt-1 font-serif-editorial text-3xl font-normal tracking-tight text-[var(--ink)]">
          {activeWorkspace.name} workspace
        </h1>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Workspace preferences and local file imports work live in your browser. Server
          integrations (alerts, API keys, SQLite backups) activate when self-hosted.
        </p>
      </header>

      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <form onSubmit={handleSaveWorkspace} className="pare-sheet space-y-4 p-5">
          <h2 className="text-sm font-semibold text-[var(--ink)]">Ledger preferences</h2>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Workspace name
            </label>
            <input
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              className="pare-input"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                Default currency
              </label>
              <select
                value={wsCurrency}
                onChange={(e) => setWsCurrency(e.target.value)}
                className="pare-input"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                Date format
              </label>
              <select
                value={wsDateFormat}
                onChange={(e) =>
                  setWsDateFormat(e.target.value as typeof activeWorkspace.dateFormat)
                }
                className="pare-input"
              >
                <option value="MMM d, yyyy">Dec 26, 2026</option>
                <option value="dd/MM/yyyy">26/12/2026</option>
                <option value="MM/dd/yyyy">12/26/2026</option>
                <option value="yyyy-MM-dd">2026-12-26</option>
                <option value="dd.MM.yyyy">26.12.2026</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button type="submit" className="pare-btn-primary">
              Save preferences
            </button>
            {wsSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--pine)]">
                <Check className="h-3.5 w-3.5" /> Saved locally
              </span>
            )}
          </div>
        </form>

        <div className="space-y-6">
          <div className="pare-sheet space-y-3 p-5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--ink-muted)]" />
              <h2 className="text-sm font-semibold text-[var(--ink)]">
                Workspaces ({workspaces.length})
              </h2>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Switch between personal and shared household ledgers, or add one to test.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => selectWorkspace(ws.id)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    ws.id === activeWorkspace.id
                      ? 'border-[var(--pine-border)] bg-[var(--pine-soft)] text-[var(--pine)]'
                      : 'border-[var(--hairline)] bg-[var(--paper)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {ws.name}
                </button>
              ))}
            </div>
            <form onSubmit={handleCreateWorkspace} className="flex gap-2">
              <input
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="New workspace (e.g. Studio)"
                className="pare-input text-xs"
              />
              <button type="submit" className="pare-btn-secondary shrink-0">
                <Plus className="h-3.5 w-3.5" />
                Create
              </button>
            </form>
          </div>

          <div className="pare-sheet space-y-3 p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--ink)]">Clear demo workspace</p>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Empties {activeWorkspace.name} in this browser session.
                </p>
              </div>
              {confirmClear ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await clearWorkspace?.()
                      setConfirmClear(false)
                    }}
                    className="pare-btn-danger pare-btn-sm"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="pare-btn-ghost pare-btn-sm"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="pare-btn-danger-ghost pare-btn-sm shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear all
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Live local importer works right inside the demo */}
      <ImportPanel />

      {/* Quiet summary of server-side capabilities */}
      <section className="pare-sheet p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              Self-hosted server integrations
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Disabled in the public browser sandbox. Included in the single Docker container.
            </p>
          </div>
          <Link to="/" hash="self-host" className="pare-btn-secondary pare-btn-sm no-underline">
            Self-host guide
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
              <Bell className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
              Renewal & deadline alerts
            </div>
            <p className="text-[var(--ink-muted)]">
              Daily reminders via ntfy, Gotify, Pushover, webhooks (Discord/Slack), or SMTP/Resend.
            </p>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
              <KeyRound className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
              REST API & /api/mcp
            </div>
            <p className="text-[var(--ink-muted)]">
              Scoped Bearer keys, OpenAPI 3.1 spec, and an embedded Streamable HTTP MCP endpoint.
            </p>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
              <Database className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
              Live SQLite backups & iCal
            </div>
            <p className="text-[var(--ink-muted)]">
              Atomic <code className="font-mono-ledger">VACUUM INTO</code> downloads, CSV/JSON
              exports, and tokenized <code className="font-mono-ledger">.ics</code> feeds.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
