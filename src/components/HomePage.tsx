import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, Check, Copy, Moon, Sun } from 'lucide-react'
import { BASELINE_FX_RATES_USD, formatMoney } from '@/lib/currencies'
import { createDemoDataset } from '@/lib/demo-data'
import {
  computeLedgerSummary,
  computePriceDelta,
  daysUntil,
  effectiveShareCents,
  formatDateDisplay,
  formatShortCycle,
  monthlyEquivalentCents,
  parseIsoDate,
  todayIso,
} from '@/lib/ledger'
import { CadenceStrip } from './CadenceStrip'
import { PareWordmark } from './PareMark'
import { ServiceMark } from './ServiceMark'

const DOCKER_COMPOSE_SNIPPET = `services:
  pare:
    image: ghcr.io/xahidex/pare:latest
    container_name: pare
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - ./data:/app/data
    environment:
      - PARE_URL=https://pare.yourdomain.com
      - DATABASE_URL=file:/app/data/pare.db
      - BETTER_AUTH_SECRET=replace-with-openssl-rand-hex-32
      - PARE_ALLOW_SIGNUPS=false`

const NOTES = [
  {
    num: '01',
    title: 'Price history happens automatically',
    body: 'Whenever you update what a service charges, Pare keeps the previous rate with a date. Gradual creep ($12.99 to $14.99 to $16.99) stays visible as a percentage change instead of disappearing.',
  },
  {
    num: '02',
    title: 'Annual spikes and one sinking fund',
    body: 'Most trackers average yearly renewals into a monthly number and still let a $200 February hit you by surprise. Pare maps out the next 12 months, marks spike months, and calculates one monthly reserve to set aside.',
  },
  {
    num: '03',
    title: 'What-if pare mode',
    body: 'Press W and check off services you are thinking about dropping. Pare recalculates your monthly and annual total on the spot before you cancel anything.',
  },
  {
    num: '04',
    title: 'Workspaces, splits, and currencies',
    body: 'Keep personal tools separate from shared household or studio bills, split individual rows (1/2, 1/4, etc.), and convert foreign billing currencies with free ECB exchange rates.',
  },
  {
    num: '05',
    title: 'Private icons and offline mobile PWA',
    body: 'Fonts are self-hosted and service favicons are fetched once on your server and cached to disk, so your browser never pings third-party icon APIs. Install it on iOS or Android and edit offline.',
  },
  {
    num: '06',
    title: 'Alerts, iCal, backups, REST, and MCP',
    body: 'Send daily renewal and trial reminders over ntfy, Gotify, Pushover, Discord/Slack webhooks, or SMTP/Resend. Subscribe to a private .ics feed, download live SQLite backups, or query your ledger over REST and /api/mcp.',
  },
] as const

interface HomePageProps {
  serverToday: string
}

export function HomePage({ serverToday }: HomePageProps) {
  const [dark, setDark] = useState(false)
  const [copiedDocker, setCopiedDocker] = useState(false)
  const [referenceToday, setReferenceToday] = useState(serverToday || todayIso())

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
    setReferenceToday(todayIso())
  }, [])

  function toggleTheme() {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('pare-theme', next ? 'dark' : 'light')
    } catch {
      // ignore
    }
  }

  function handleCopyDocker() {
    void navigator.clipboard.writeText(DOCKER_COMPOSE_SNIPPET)
    setCopiedDocker(true)
    setTimeout(() => setCopiedDocker(false), 1800)
  }

  const preview = useMemo(() => {
    const data = createDemoDataset(referenceToday)
    const personalSubs = data.subscriptions.filter((s) => s.workspaceId === 'ws_demo_personal')
    const summary = computeLedgerSummary(
      personalSubs,
      'USD',
      BASELINE_FX_RATES_USD,
      new Set(),
      parseIsoDate(referenceToday),
    )
    const topRows = [...personalSubs]
      .filter((s) => s.status === 'active' || s.status === 'trial')
      .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate))
      .slice(0, 4)

    return {
      summary,
      topRows,
      historyBySubId: data.historyBySubId,
    }
  }, [referenceToday])

  return (
    <div className="min-h-[100dvh] bg-[var(--paper)] text-[var(--ink)]">
      {/* Quiet top bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--hairline)] bg-[var(--paper)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center no-underline">
            <PareWordmark size="sm" />
          </Link>

          <nav aria-label="Home navigation" className="hidden items-center gap-5 text-[13px] md:flex">
            <a
              href="#features"
              className="text-[var(--ink-secondary)] no-underline transition-colors hover:text-[var(--ink)]"
            >
              What it does
            </a>
            <a
              href="#self-host"
              className="text-[var(--ink-secondary)] no-underline transition-colors hover:text-[var(--ink)]"
            >
              Self-host
            </a>
            <a
              href="https://github.com/XahidEx/Pare"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-[var(--ink-secondary)] no-underline transition-colors hover:text-[var(--ink)]"
            >
              GitHub
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="pare-btn-ghost pare-btn-icon"
              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={dark ? 'Paper (light) mode' : 'Charcoal (dark) mode'}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link to="/login" className="pare-btn-secondary pare-btn-sm no-underline">
              Sign in
            </Link>
            <Link to="/demo" className="pare-btn-primary pare-btn-sm no-underline">
              Try demo
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
        {/* Editorial opening */}
        <section className="pt-12 pb-10 sm:pt-16 sm:pb-12">
          <div className="max-w-2xl">
            <p className="font-mono-ledger text-[11px] uppercase tracking-widest text-[var(--pine)]">
              Self-hosted subscription ledger
            </p>
            <h1 className="mt-3 font-serif-editorial text-[38px] leading-[1.08] font-normal tracking-tight text-[var(--ink)] sm:text-[52px]">
              Know what hits your card before it does.
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-[var(--ink-secondary)] sm:text-[16px]">
              Pare is a single-container ledger backed by SQLite. Keep recurring charges in one
              quiet place, record price hikes automatically, and set aside a steady monthly reserve
              for annual renewals without handing over bank logins.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Link to="/demo" className="pare-btn-primary no-underline">
                Try live demo
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link to="/login" className="pare-btn-secondary no-underline">
                Sign in
              </Link>
              <a
                href="#self-host"
                className="pare-btn-ghost no-underline"
              >
                Self-host with Docker
              </a>
            </div>

            <p className="mt-5 font-mono-ledger text-[11px] text-[var(--ink-muted)]">
              MIT licensed · One SQLite file · No telemetry or third-party CDNs
            </p>
          </div>
        </section>

        {/* Live interactive preview frame (adapts to light & dark mode natively) */}
        <section aria-label="Interactive ledger preview" className="pb-16 sm:pb-20">
          <div className="pare-sheet overflow-hidden">
            {/* Subtle frame bar */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] bg-[var(--paper)]/80 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0 text-[var(--ink-muted)]">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--pine)]" />
                <span className="truncate font-mono-ledger text-[11px]">
                  Sample personal ledger
                </span>
              </div>
              <Link
                to="/demo"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--pine)] no-underline hover:underline underline-offset-2"
              >
                <span className="hidden sm:inline">Open full interactive demo</span>
                <span className="sm:hidden">Open demo</span>
                <ArrowRight className="h-3 w-3 shrink-0" />
              </Link>
            </div>

            <div className="space-y-5 bg-[var(--paper)]/45 p-4 sm:p-6">
              {/* Summary strip */}
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hairline)] pb-4">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Monthly commitment · Personal
                  </p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-serif-editorial text-4xl leading-none font-normal tracking-tight text-[var(--ink)] tabular">
                      {formatMoney(preview.summary.monthlyCommitmentCents, 'USD')}
                    </span>
                    <span className="text-xs text-[var(--ink-muted)]">/ month</span>
                  </div>
                </div>
                <dl className="flex flex-wrap gap-x-6 gap-y-2 text-xs tabular">
                  <div>
                    <dt className="text-[var(--ink-muted)]">Annual run rate</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
                      {formatMoney(preview.summary.annualRunRateCents, 'USD')}/yr
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-muted)]">Monthly sinking fund</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
                      {formatMoney(preview.summary.sinkingFundMonthlyCents, 'USD')}/mo
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-muted)]">Active services</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
                      {preview.summary.counts.active + preview.summary.counts.trial}{' '}
                      <span className="font-normal text-[var(--ochre)]">(1 trial)</span>
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Hoverable real 12-month bar chart */}
              <CadenceStrip forecast={preview.summary.forecast} currency="USD" />

              {/* Compact sample ledger slice */}
              <div className="pare-sheet divide-y divide-[var(--hairline)] overflow-hidden">
                {preview.topRows.map((sub) => {
                  const monthly = monthlyEquivalentCents(sub, 'USD', BASELINE_FX_RATES_USD)
                  const share = effectiveShareCents(sub)
                  const dLeft = daysUntil(sub.nextRenewalDate, referenceToday)
                  const delta = computePriceDelta(preview.historyBySubId[sub.id] ?? [])
                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ServiceMark
                          name={sub.name}
                          websiteUrl={sub.websiteUrl || sub.cancelUrl}
                          accentColor={sub.accentColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-[13px] font-medium text-[var(--ink)]">
                              {sub.name}
                            </span>
                            {sub.status === 'trial' && (
                              <span className="rounded border border-[var(--ochre-border)] bg-[var(--ochre-soft)] px-1.5 text-[10px] font-medium text-[var(--ochre)]">
                                Trial
                              </span>
                            )}
                            {sub.splitCount > 1 && (
                              <span className="rounded border border-[var(--hairline)] bg-[var(--paper)] px-1.5 text-[10px] text-[var(--ink-secondary)] tabular">
                                1/{sub.splitCount}
                              </span>
                            )}
                            {delta && delta.percentChange > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded border border-[var(--rust-border)] bg-[var(--rust-soft)] px-1 text-[10px] font-medium text-[var(--rust)] tabular">
                                +{delta.percentChange}%
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)] tabular">
                            {formatDateDisplay(sub.nextRenewalDate)} · in {dLeft}d
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular">
                        <div className="text-[13px] font-semibold text-[var(--ink)]">
                          {formatMoney(monthly, 'USD')}
                          <span className="text-[11px] font-normal text-[var(--ink-muted)]">
                            /mo
                          </span>
                        </div>
                        {(sub.currency !== 'USD' || sub.splitCount > 1) && (
                          <div className="text-[10px] text-[var(--ink-muted)]">
                            {formatMoney(share, sub.currency)}
                            {formatShortCycle(sub.billingCycle, sub.cycleDays)}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-center text-xs text-[var(--ink-muted)]">
            Hover the bars above to inspect monthly spikes, or{' '}
            <Link
              to="/demo"
              className="text-[var(--ink)] underline decoration-[var(--hairline-strong)] underline-offset-2 hover:decoration-[var(--pine)]"
            >
              open the full sandbox
            </Link>{' '}
            to edit prices, test quick add, and try What-if pare.
          </p>
        </section>

        {/* Plain-spoken features */}
        <section id="features" className="scroll-mt-20 border-t border-[var(--hairline)] py-14 sm:py-16">
          <div className="mb-10 max-w-xl">
            <p className="font-mono-ledger text-[11px] uppercase tracking-widest text-[var(--ink-muted)]">
              What it does
            </p>
            <h2 className="mt-2 font-serif-editorial text-3xl font-normal tracking-tight text-[var(--ink)]">
              Built for clarity, not dashboards.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-x-12 gap-y-8 sm:grid-cols-2">
            {NOTES.map((item) => (
              <div key={item.num} className="border-t border-[var(--hairline)] pt-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono-ledger text-[11px] text-[var(--pine)]">
                    {item.num}
                  </span>
                  <h3 className="text-[15px] font-semibold tracking-tight text-[var(--ink)]">
                    {item.title}
                  </h3>
                </div>
                <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Self-hosting section */}
        <section id="self-host" className="scroll-mt-20 border-t border-[var(--hairline)] py-14 sm:py-16">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="font-mono-ledger text-[11px] uppercase tracking-widest text-[var(--ink-muted)]">
                Self-host
              </p>
              <h2 className="mt-2 font-serif-editorial text-3xl font-normal tracking-tight text-[var(--ink)]">
                One container, one database file.
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                Runs on any x86_64 or ARM64 box (Raspberry Pi, Oracle Ampere, or a small VPS) with
                no Redis or external Postgres container to babysit.
              </p>
              <p className="mt-3 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                The first visit opens <code className="font-mono-ledger text-xs">/setup</code> to
                create your owner account and locks public sign-ups immediately after. Put it behind
                Caddy, Traefik, Nginx, or a Cloudflare Tunnel for HTTPS.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <a
                  href="https://github.com/XahidEx/Pare"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pare-btn-secondary pare-btn-sm no-underline"
                >
                  View on GitHub
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
                <Link to="/demo" className="pare-btn-primary pare-btn-sm no-underline">
                  Try demo first
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="pare-sheet overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--hairline)] bg-[var(--paper)]/70 px-4 py-2">
                  <span className="font-mono-ledger text-[11px] text-[var(--ink-muted)]">
                    docker-compose.yml
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyDocker}
                    className="pare-btn-ghost pare-btn-sm"
                  >
                    {copiedDocker ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--pine)]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="m-0 overflow-x-auto p-4 font-mono-ledger text-[12px] leading-relaxed text-[var(--ink)]">
                  <code>{DOCKER_COMPOSE_SNIPPET}</code>
                </pre>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet footer */}
      <footer className="border-t border-[var(--hairline)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[var(--ink-muted)] sm:px-6">
          <div className="flex items-center gap-3">
            <PareWordmark size="sm" />
            <span>·</span>
            <span>MIT License</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/demo" className="text-[var(--ink-secondary)] no-underline hover:text-[var(--ink)]">
              Live demo
            </Link>
            <Link to="/login" className="text-[var(--ink-secondary)] no-underline hover:text-[var(--ink)]">
              Sign in
            </Link>
            <a
              href="https://github.com/XahidEx/Pare"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--ink-secondary)] no-underline hover:text-[var(--ink)]"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
