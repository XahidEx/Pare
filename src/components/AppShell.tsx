import { useEffect, useState, type ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  Calendar,
  CloudOff,
  List,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  TrendingUp,
} from 'lucide-react'
import type { WorkspaceRow } from '@/db/schema'
import { authClient } from '@/lib/auth-client'
import { PareWordmark } from './PareMark'

interface AppShellProps {
  workspaces: WorkspaceRow[]
  activeWorkspace: WorkspaceRow
  localMode: boolean
  demoMode?: boolean
  basePath?: '' | '/demo'
  topBanner?: ReactNode
  userEmail: string
  isOnline: boolean
  pendingSyncCount: number
  syncStatus: 'idle' | 'syncing' | 'error'
  onSyncNow: () => Promise<void>
  onSelectWorkspace: (workspaceId: string) => void
  onOpenQuickAdd: () => void
  children: ReactNode
}

const NAV_ITEMS = [
  { segment: '', label: 'Ledger', icon: List },
  { segment: '/calendar', label: 'Calendar', icon: Calendar },
  { segment: '/forecast', label: 'Forecast', icon: TrendingUp },
  { segment: '/settings', label: 'Settings', icon: Settings },
] as const

export function AppShell({
  workspaces,
  activeWorkspace,
  localMode,
  demoMode = false,
  basePath = '',
  topBanner,
  userEmail,
  isOnline,
  pendingSyncCount,
  syncStatus,
  onSyncNow,
  onSelectWorkspace,
  onOpenQuickAdd,
  children,
}: AppShellProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [dark, setDark] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenQuickAdd()
      } else if (!typing && e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        onOpenQuickAdd()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onOpenQuickAdd])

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

  async function handleSignOut() {
    await authClient.signOut()
    window.location.href = '/login'
  }

  const showSyncPill = !demoMode && (!isOnline || pendingSyncCount > 0 || syncStatus === 'syncing')

  function navTarget(segment: (typeof NAV_ITEMS)[number]['segment']) {
    if (basePath === '/demo') {
      return segment === '' ? '/demo' : (`/demo${segment}` as const)
    }
    return (segment === '' ? '/' : segment) as '/' | '/calendar' | '/forecast' | '/settings'
  }

  function isNavActive(segment: (typeof NAV_ITEMS)[number]['segment']) {
    const target = navTarget(segment)
    if (segment === '') {
      return pathname === target || pathname === `${target}/`
    }
    return pathname.startsWith(target)
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--paper)] text-[var(--ink)]">
      {topBanner}
      {/* Quiet top bar with iOS standalone safe-area inset */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--hairline)] bg-[var(--paper)]/92 backdrop-blur-md"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-5 min-w-0">
            <Link
              to="/"
              className="flex items-center text-[var(--ink)] no-underline shrink-0"
              title={demoMode ? 'Back to Pare homepage' : 'Pare Ledger'}
            >
              <PareWordmark size="sm" />
            </Link>

            {/* Workspace selector */}
            {workspaces.length > 1 ? (
              <select
                aria-label="Active workspace"
                value={activeWorkspace.id}
                onChange={(e) => onSelectWorkspace(e.target.value)}
                className="h-8 max-w-[125px] truncate rounded-md border border-[var(--hairline-strong)] bg-[var(--sheet)] px-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--ink-muted)] focus:border-[var(--pine)] focus:outline-none cursor-pointer sm:max-w-none sm:px-2.5"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="hidden sm:inline-flex h-8 items-center rounded-md border border-[var(--hairline)] bg-[var(--sheet)] px-2.5 text-xs text-[var(--ink-secondary)]">
                {activeWorkspace.name}
              </span>
            )}

            {/* Desktop primary navigation */}
            <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const to = navTarget(item.segment)
                const active = isNavActive(item.segment)
                return (
                  <Link
                    key={to}
                    to={to}
                    className={`inline-flex h-8 items-center rounded-md px-2.5 text-[13px] font-medium transition-colors no-underline ${
                      active
                        ? 'bg-[var(--inset)] text-[var(--ink)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--inset)]/60'
                    }`}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Quiet offline / sync pill — only rendered when relevant */}
            {showSyncPill && (
              <button
                type="button"
                onClick={() => void onSyncNow()}
                title={
                  !isOnline
                    ? 'Working offline — edits are saved locally and sync automatically when reconnected'
                    : 'Click to sync queued changes now'
                }
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium tabular cursor-pointer ${
                  !isOnline
                    ? 'border-[var(--ochre-border)] bg-[var(--ochre-soft)] text-[var(--ochre)]'
                    : 'border-[var(--pine-border)] bg-[var(--pine-soft)] text-[var(--pine)]'
                }`}
              >
                {!isOnline ? (
                  <>
                    <CloudOff className="h-3 w-3 shrink-0" />
                    <span>
                      Offline{pendingSyncCount > 0 ? ` · ${pendingSyncCount} queued` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <RefreshCw
                      className={`h-3 w-3 shrink-0 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {syncStatus === 'syncing'
                        ? 'Syncing…'
                        : `${pendingSyncCount} pending`}
                    </span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenQuickAdd}
              title="Quick add subscription (⌘K or N)"
              className="pare-btn-primary pare-btn-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
              <kbd className="hidden sm:inline-flex items-center rounded bg-white/15 px-1 py-0.5 font-mono-ledger text-[10px] leading-none dark:bg-black/15">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="pare-btn-ghost pare-btn-icon"
              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={dark ? 'Paper (light) mode' : 'Charcoal (dark) mode'}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {!localMode && !demoMode && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="pare-btn-ghost pare-btn-icon"
                title={`Sign out (${userEmail})`}
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main
        className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 sm:pt-8 md:pb-12"
        style={{ paddingBottom: 'calc(5.75rem + env(safe-area-inset-bottom, 0px))' }}
      >
        {children}
      </main>

      {/* Native-feeling mobile bottom tab bar with iOS safe-area inset */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--hairline)] bg-[var(--paper)]/96 backdrop-blur-md md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const to = navTarget(item.segment)
            const active = isNavActive(item.segment)
            return (
              <Link
                key={to}
                to={to}
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium no-underline transition-colors ${
                  active ? 'text-[var(--pine)]' : 'text-[var(--ink-muted)]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 h-[2px] w-8 rounded-full bg-[var(--pine)]" />
                )}
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.75} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
