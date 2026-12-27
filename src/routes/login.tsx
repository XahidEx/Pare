import { useState } from 'react'
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router'
import { PareWordmark } from '@/components/PareMark'
import { authClient } from '@/lib/auth-client'
import { getAppBootstrapFn } from '@/server/functions'

export const Route = createFileRoute('/login')({
  loader: async () => {
    const boot = await getAppBootstrapFn()
    if (boot.state === 'needs_setup' && !boot.publicSite) throw redirect({ to: '/setup' })
    if (boot.state === 'ready') throw redirect({ to: '/' })
    return {
      publicSite: boot.publicSite,
    }
  },
  component: LoginPage,
})

function LoginPage() {
  const { publicSite } = Route.useLoaderData()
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
          <div className="mb-4">
            {publicSite ? (
              <Link to="/" className="inline-flex no-underline">
                <PareWordmark size="md" />
              </Link>
            ) : (
              <PareWordmark size="md" />
            )}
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

        {publicSite && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
            <Link
              to="/demo"
              className="font-medium text-[var(--pine)] no-underline hover:underline underline-offset-2"
            >
              Try live demo →
            </Link>
            <Link
              to="/"
              className="text-[var(--ink-secondary)] no-underline hover:text-[var(--ink)]"
            >
              Back to homepage
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
