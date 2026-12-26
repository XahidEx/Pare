import { useState } from 'react'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { authClient } from '@/lib/auth-client'
import { getAppBootstrapFn } from '@/server/functions'

export const Route = createFileRoute('/login')({
  beforeLoad: async () => {
    const boot = await getAppBootstrapFn()
    if (boot.state === 'needs_setup') throw redirect({ to: '/setup' })
    if (boot.state === 'ready') throw redirect({ to: '/' })
  },
  component: LoginPage,
})

function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = await authClient.signIn.email({ email, password })
      if (res.error) {
        setError(res.error.message || 'Invalid email or password')
        setSubmitting(false)
        return
      }
      await navigate({ to: '/' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed')
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--paper)] px-4 py-12">
      <div className="w-full max-w-sm">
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
            Sign in
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Open your self-hosted subscription ledger.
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
              Email
            </label>
            <input
              required
              autoFocus
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pare-input"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Password
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pare-input"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="pare-btn-primary w-full py-2.5 text-sm"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
