import { useState } from 'react'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { CURRENCIES } from '@/lib/currencies'
import { completeInitialSetupFn, getAppBootstrapFn } from '@/server/functions'

export const Route = createFileRoute('/setup')({
  beforeLoad: async () => {
    const boot = await getAppBootstrapFn()
    if (boot.state === 'ready') throw redirect({ to: '/' })
    if (boot.state === 'unauthenticated') throw redirect({ to: '/login' })
  },
  component: SetupPage,
})

function SetupPage() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [defaultCurrency, setDefaultCurrency] = useState('USD')
  const [seedDemo, setSeedDemo] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await completeInitialSetupFn({
        data: { name, email, password, defaultCurrency, seedDemo },
      })
      await navigate({ to: '/' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed')
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--paper)] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-7">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--pine)] font-serif-editorial text-base font-medium text-[#f8f7f4]">
              P
            </span>
            <span className="font-serif-editorial text-2xl font-medium tracking-tight text-[var(--ink)]">
              Pare
            </span>
          </div>
          <h1 className="font-serif-editorial text-3xl font-normal tracking-tight text-[var(--ink)]">
            Set up your ledger
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
            Create the first account to lock this instance before adding your subscriptions.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="pare-sheet space-y-4 p-6">
          {error && (
            <div className="rounded-md border border-[var(--rust-border)] bg-[var(--rust-soft)] px-3 py-2 text-xs text-[var(--rust)]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Your name
            </label>
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex"
              className="pare-input"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Email address
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@example.com"
              className="pare-input"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Password (min. 8 characters)
            </label>
            <input
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="pare-input"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Default currency
            </label>
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
              className="pare-input"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-2.5 rounded-md border border-[var(--hairline)] bg-[var(--paper)] px-3 py-2.5 text-xs text-[var(--ink-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={seedDemo}
              onChange={(e) => setSeedDemo(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-[var(--pine)]"
            />
            <span>
              <strong className="font-medium text-[var(--ink)]">
                Preload realistic sample ledger
              </strong>
              <br />
              Includes price hikes, annual renewal spikes, a trial countdown, and a shared split so
              you can explore right away.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="pare-btn-primary w-full py-2.5 text-sm"
          >
            {submitting ? 'Creating ledger…' : 'Create account & open Pare'}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-[var(--ink-muted)]">
          All data stays in your local SQLite file. Zero telemetry.
        </p>
      </div>
    </div>
  )
}
