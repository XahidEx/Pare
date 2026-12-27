import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  Bell,
  Check,
  Copy,
  Database,
  Download,
  KeyRound,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { CURRENCIES } from '@/lib/currencies'
import {
  clearWorkspaceSubscriptionsFn,
  createApiKeyFn,
  createNotificationChannelFn,
  createWorkspaceFn,
  deleteApiKeyFn,
  deleteNotificationChannelFn,
  syncFxRatesFn,
  testNotificationChannelFn,
  updateWorkspaceSettingsFn,
} from '@/server/functions'
import { ImportPanel } from '@/components/ImportPanel'
import { usePareApp } from '@/components/pare-context'

export const Route = createFileRoute('/_app/settings')({
  component: SettingsPage,
})

function SettingsPage() {
  const {
    activeWorkspace,
    workspaces,
    fxUpdatedAt,
    notificationChannels,
    apiKeys,
    localMode,
    appOrigin,
    isOnline,
    pendingSyncCount,
    syncStatus,
    syncError,
    syncNow,
    refresh,
    selectWorkspace,
  } = usePareApp()

  // Workspace preferences
  const [wsName, setWsName] = useState(activeWorkspace.name)
  const [wsCurrency, setWsCurrency] = useState(activeWorkspace.defaultCurrency)
  const [wsDateFormat, setWsDateFormat] = useState(activeWorkspace.dateFormat)
  const [savingWs, setSavingWs] = useState(false)
  const [wsSavedNotice, setWsSavedNotice] = useState(false)

  // New household workspace
  const [newWsName, setNewWsName] = useState('')
  const [creatingWs, setCreatingWs] = useState(false)

  // FX Sync
  const [syncingFx, setSyncingFx] = useState(false)
  const [fxNotice, setFxNotice] = useState<string | null>(null)

  // Notification channel form
  const [chType, setChType] = useState<'ntfy' | 'gotify' | 'pushover' | 'webhook' | 'email'>('ntfy')
  const [chName, setChName] = useState('')
  const [chField1, setChField1] = useState('')
  const [chField2, setChField2] = useState('')
  const [chDaysBefore, setChDaysBefore] = useState('3')
  const [savingCh, setSavingCh] = useState(false)
  const [testNotice, setTestNotice] = useState<string | null>(null)

  // API keys
  const [newKeyName, setNewKeyName] = useState('')
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearing, setClearing] = useState(false)

  const icalUrl = `${appOrigin}/api/v1/calendar/${activeWorkspace.calendarToken}.ics`
  const mcpUrl = `${appOrigin}/api/mcp`

  async function handleSaveWorkspace(e: React.FormEvent) {
    e.preventDefault()
    setSavingWs(true)
    try {
      await updateWorkspaceSettingsFn({
        data: {
          workspaceId: activeWorkspace.id,
          name: wsName,
          defaultCurrency: wsCurrency,
          dateFormat: wsDateFormat,
        },
      })
      await refresh()
      setWsSavedNotice(true)
      setTimeout(() => setWsSavedNotice(false), 2000)
    } finally {
      setSavingWs(false)
    }
  }

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault()
    if (!newWsName.trim() || creatingWs) return
    setCreatingWs(true)
    try {
      const ws = await createWorkspaceFn({
        data: {
          name: newWsName.trim(),
          type: 'household',
          defaultCurrency: activeWorkspace.defaultCurrency,
        },
      })
      setNewWsName('')
      selectWorkspace(ws.id)
    } finally {
      setCreatingWs(false)
    }
  }

  async function handleSyncFx() {
    if (syncingFx) return
    setSyncingFx(true)
    setFxNotice(null)
    try {
      const res = await syncFxRatesFn()
      await refresh()
      setFxNotice(`Synced ${res.updatedCount} live ECB exchange rates.`)
    } catch (err) {
      setFxNotice(err instanceof Error ? err.message : 'FX sync failed')
    } finally {
      setSyncingFx(false)
    }
  }

  async function handleAddChannel(e: React.FormEvent) {
    e.preventDefault()
    if (!chName.trim() || savingCh) return
    setSavingCh(true)
    try {
      const config: Record<string, string> =
        chType === 'ntfy'
          ? { serverUrl: chField2 || 'https://ntfy.sh', topic: chField1 }
          : chType === 'gotify'
            ? { serverUrl: chField1, token: chField2 }
            : chType === 'pushover'
              ? { appToken: chField1, userKey: chField2 }
              : chType === 'webhook'
                ? { url: chField1 }
                : chField2.trim().startsWith('smtp')
                  ? { to: chField1, smtpUrl: chField2.trim() }
                  : { to: chField1, resendApiKey: chField2.trim() }

      await createNotificationChannelFn({
        data: {
          workspaceId: activeWorkspace.id,
          type: chType,
          name: chName.trim(),
          config,
          daysBefore: Math.max(0, Number(chDaysBefore) || 3),
          notifyTrials: true,
          notifyCancelDeadlines: true,
        },
      })
      setChName('')
      setChField1('')
      setChField2('')
      await refresh()
    } finally {
      setSavingCh(false)
    }
  }

  async function handleTestChannel(id: string) {
    setTestNotice('Sending test notification…')
    const res = await testNotificationChannelFn({
      data: { workspaceId: activeWorkspace.id, id },
    })
    setTestNotice(res.ok ? `Success: ${res.detail}` : `Failed: ${res.detail}`)
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault()
    if (!newKeyName.trim()) return
    const res = await createApiKeyFn({
      data: { workspaceId: activeWorkspace.id, name: newKeyName.trim() },
    })
    setCreatedRawKey(res.rawKey)
    setNewKeyName('')
    await refresh()
  }

  return (
    <div className="space-y-8">
      <header className="border-b border-[var(--hairline)] pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
          Settings & integrations
        </p>
        <h1 className="mt-1 font-serif-editorial text-3xl font-normal tracking-tight text-[var(--ink)]">
          {activeWorkspace.name} workspace
        </h1>
        {localMode && (
          <p className="mt-1.5 text-xs text-[var(--ochre)]">
            Running with <code className="font-mono-ledger">PARE_LOCAL_MODE=true</code> (single-user
            no-login mode for local/VPN homelabs).
          </p>
        )}
      </header>

      {/* Workspace preferences & FX */}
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
            <button type="submit" disabled={savingWs} className="pare-btn-primary">
              {savingWs ? 'Saving…' : 'Save preferences'}
            </button>
            {wsSavedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--pine)]">
                <Check className="h-3.5 w-3.5" /> Saved
              </span>
            )}
          </div>
        </form>

        {/* Workspaces + Free FX sync */}
        <div className="space-y-6">
          <div className="pare-sheet space-y-3 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--ink-muted)]" />
                <h2 className="text-sm font-semibold text-[var(--ink)]">
                  Workspaces ({workspaces.length})
                </h2>
              </div>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Keep personal subscriptions separate from shared household or business bills.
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
                placeholder="New workspace (e.g. Family)"
                className="pare-input text-xs"
              />
              <button type="submit" disabled={creatingWs} className="pare-btn-secondary shrink-0">
                <Plus className="h-3.5 w-3.5" />
                Create
              </button>
            </form>
          </div>

          <div className="pare-sheet space-y-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--ink)]">Exchange rates</h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Free ECB rates via Frankfurter. No API key required.
                </p>
              </div>
              <button
                type="button"
                disabled={syncingFx}
                onClick={() => void handleSyncFx()}
                className="pare-btn-secondary pare-btn-sm shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingFx ? 'animate-spin' : ''}`} />
                Sync rates
              </button>
            </div>
            {fxNotice && <p className="text-xs text-[var(--pine)]">{fxNotice}</p>}
            {fxUpdatedAt && (
              <p className="text-[11px] text-[var(--ink-muted)] tabular">
                Last updated: {fxUpdatedAt.slice(0, 16).replace('T', ' ')} UTC
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Notification channels */}
      <section className="pare-sheet space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[var(--ink-muted)]" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink)]">Renewal & deadline alerts</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Daily in-process check for upcoming renewals, ending trials, and contract notice
              deadlines.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddChannel} className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
              Channel
            </label>
            <select
              value={chType}
              onChange={(e) => setChType(e.target.value as typeof chType)}
              className="pare-input text-xs"
            >
              <option value="ntfy">ntfy</option>
              <option value="gotify">Gotify</option>
              <option value="pushover">Pushover</option>
              <option value="webhook">Discord / Slack / Webhook</option>
              <option value="email">Email (SMTP / Resend)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
              Label
            </label>
            <input
              required
              value={chName}
              onChange={(e) => setChName(e.target.value)}
              placeholder="e.g. Phone"
              className="pare-input text-xs"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
              {chType === 'ntfy'
                ? 'Topic'
                : chType === 'gotify'
                  ? 'Server URL'
                  : chType === 'pushover'
                    ? 'App token'
                    : chType === 'webhook'
                      ? 'Webhook URL'
                      : 'Recipient email'}
            </label>
            <input
              required
              value={chField1}
              onChange={(e) => setChField1(e.target.value)}
              placeholder={
                chType === 'ntfy'
                  ? 'pare-bills'
                  : chType === 'gotify'
                    ? 'https://gotify.example.com'
                    : chType === 'pushover'
                      ? 'App token'
                      : chType === 'webhook'
                        ? 'https://discord.com/api/webhooks/…'
                        : 'you@example.com'
              }
              className="pare-input text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            {chType !== 'webhook' && (
              <>
                <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                  {chType === 'ntfy'
                    ? 'Server'
                    : chType === 'gotify'
                      ? 'App token'
                      : chType === 'pushover'
                        ? 'User key'
                        : 'SMTP / Resend'}
                </label>
                <input
                  value={chField2}
                  onChange={(e) => setChField2(e.target.value)}
                  placeholder={
                    chType === 'ntfy'
                      ? 'https://ntfy.sh'
                      : chType === 'gotify'
                        ? 'App token'
                        : chType === 'pushover'
                          ? 'User key'
                          : 'smtp://… or Resend key'
                  }
                  className="pare-input text-xs"
                />
              </>
            )}
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
              Days before
            </label>
            <input
              type="number"
              min={0}
              max={30}
              value={chDaysBefore}
              onChange={(e) => setChDaysBefore(e.target.value)}
              className="pare-input text-xs tabular"
            />
          </div>
          <div className="sm:col-span-1">
            <button type="submit" disabled={savingCh} className="pare-btn-primary w-full">
              Add
            </button>
          </div>
        </form>

        {testNotice && <p className="text-xs text-[var(--ink-secondary)]">{testNotice}</p>}

        {notificationChannels.length > 0 && (
          <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)] pt-2">
            {notificationChannels.map((ch) => (
              <div key={ch.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div>
                  <span className="font-medium text-[var(--ink)]">{ch.name}</span>
                  <span className="ml-2 rounded border border-[var(--hairline)] bg-[var(--paper)] px-1.5 py-0.5 font-mono-ledger text-[10px] uppercase text-[var(--ink-muted)]">
                    {ch.type}
                  </span>
                  <span className="ml-2 text-[var(--ink-muted)] tabular">
                    {ch.daysBefore}d notice
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleTestChannel(ch.id)}
                    className="pare-btn-ghost pare-btn-sm"
                  >
                    <Send className="h-3 w-3" /> Test
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteNotificationChannelFn({
                        data: { workspaceId: activeWorkspace.id, id: ch.id },
                      })
                      await refresh()
                    }}
                    className="pare-btn-danger-ghost pare-btn-icon"
                    aria-label={`Remove ${ch.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* API Keys, MCP & Exports */}
      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="pare-sheet space-y-4 p-5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--ink-muted)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink)]">REST API & built-in MCP</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Use the same workspace key for REST requests or MCP clients over Streamable HTTP.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateKey} className="flex gap-2">
            <input
              required
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Key label (e.g. Claude, scripts)"
              className="pare-input text-xs"
            />
            <button type="submit" className="pare-btn-secondary shrink-0">
              Generate
            </button>
          </form>

          {createdRawKey && (
            <div className="rounded-md border border-[var(--pine-border)] bg-[var(--pine-soft)] p-3 text-xs">
              <p className="font-medium text-[var(--pine)]">
                Copy this key now — it won&apos;t be shown again:
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded bg-[var(--sheet)] px-2.5 py-1.5 font-mono-ledger text-[11px] text-[var(--ink)]">
                <span className="truncate">{createdRawKey}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(createdRawKey)
                    setCopiedKey(true)
                    setTimeout(() => setCopiedKey(false), 1800)
                  }}
                  className="shrink-0 text-[var(--pine)] cursor-pointer"
                >
                  {copiedKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          )}

          {apiKeys.length > 0 && (
            <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)] pt-2">
              {apiKeys.map((k) => (
                <div key={k.id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <span className="font-medium text-[var(--ink)]">{k.name}</span>
                    <span className="ml-2 font-mono-ledger text-[11px] text-[var(--ink-muted)]">
                      {k.keyPrefix}…
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteApiKeyFn({
                        data: { workspaceId: activeWorkspace.id, id: k.id },
                      })
                      await refresh()
                    }}
                    className="pare-btn-danger-ghost pare-btn-sm"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1 overflow-x-auto rounded-md border border-[var(--hairline)] bg-[var(--paper)] p-3 font-mono-ledger text-[11px] text-[var(--ink-secondary)]">
            <div className="whitespace-nowrap">REST: {appOrigin}/api/v1/subscriptions</div>
            <div className="whitespace-nowrap">OpenAPI: {appOrigin}/api/v1/openapi/json</div>
            <div className="whitespace-nowrap">MCP: {mcpUrl}</div>
          </div>
        </div>

        {/* Data portability */}
        <div className="pare-sheet space-y-4 p-5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink)]">Data ownership & export</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Your ledger is never locked in. Export anytime or subscribe from any calendar app.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/v1/export?format=csv&workspaceId=${activeWorkspace.id}`}
              className="pare-btn-secondary pare-btn-sm no-underline"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
            <a
              href={`/api/v1/export?format=json&workspaceId=${activeWorkspace.id}`}
              className="pare-btn-secondary pare-btn-sm no-underline"
            >
              <Download className="h-3.5 w-3.5" /> Export JSON
            </a>
            <a href="/api/v1/backup" className="pare-btn-secondary pare-btn-sm no-underline">
              <Database className="h-3.5 w-3.5" /> SQLite backup (.db)
            </a>
            <a href={icalUrl} className="pare-btn-secondary pare-btn-sm no-underline">
              <Download className="h-3.5 w-3.5" /> Download .ics
            </a>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            SQLite backups use <code className="font-mono-ledger">VACUUM INTO</code>, safe to run
            while Pare is live.
          </p>

          <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--hairline)] bg-[var(--paper)] px-3 py-2 text-xs">
            <div className="flex items-center gap-2 text-[var(--ink-secondary)]">
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-[var(--pine)]" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-[var(--ochre)]" />
              )}
              <span className="tabular">
                {isOnline ? 'Connected · Offline cache active' : 'Offline · Edits queued locally'}
                {pendingSyncCount > 0 ? ` (${pendingSyncCount} pending)` : ''}
              </span>
            </div>
            <button
              type="button"
              disabled={!isOnline || syncStatus === 'syncing'}
              onClick={() => void syncNow()}
              className="pare-btn-ghost pare-btn-sm"
            >
              <RefreshCw
                className={`h-3 w-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
              />
              Sync
            </button>
          </div>
          {syncError && <p className="text-xs text-[var(--rust)]">{syncError}</p>}

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Private iCal subscription URL
            </label>
            <input
              readOnly
              value={icalUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="pare-input font-mono-ledger text-[11px]"
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--hairline)] pt-4">
            <div>
              <p className="text-xs font-medium text-[var(--ink)]">Clear workspace ledger</p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Removes all subscriptions and price history in {activeWorkspace.name}.
              </p>
            </div>
            {confirmClear ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={async () => {
                    setClearing(true)
                    try {
                      await clearWorkspaceSubscriptionsFn({
                        data: { workspaceId: activeWorkspace.id },
                      })
                      setConfirmClear(false)
                      await refresh()
                    } finally {
                      setClearing(false)
                    }
                  }}
                  className="pare-btn-danger pare-btn-sm"
                >
                  {clearing ? 'Clearing…' : 'Confirm clear'}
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
      </section>

      {/* Local JSON & bank statement importer */}
      <ImportPanel />
    </div>
  )
}
