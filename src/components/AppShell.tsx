import { useEffect, useState, type ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  Calendar,
  CloudOff,
  FileUp,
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

interface AppShellProps {
  workspaces: WorkspaceRow[]
  activeWorkspace: WorkspaceRow
  localMode: boolean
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
  { to: '/', label: 'Ledger', icon: List },
  { to: '/calendar', label: 'Calendar', icon: Calendar },
  { to: '/forecast', label: 'Forecast', icon: TrendingUp },
  { to: '/import', label: 'Import', icon: FileUp },
  { to: '/settings', label: 'Settings', icon: Settings },
] as const

export function AppShell({
  workspaces,
  activeWorkspace,
  localMode,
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

  const showSyncPill = !isOnline || pendingSyncCount > 0 || syncStatus === 'syncing'

  return (
    <div className="min-h-[100dvh] bg-[var(--paper)] text-[var(--ink)]">
      {/* Quiet top bar with iOS standalone safe-area inset */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--hairline)] bg-[var(--paper)]/92 backdrop-blur-md"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-5 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2 text-[var(--ink)] no-underline shrink-0"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-[5px] bg-[var(--pine)] font-serif-editorial text-sm font-medium text-[#f8f7f4] dark:text-[#0e1a15]">
                P
              </span>
              <span className="font-serif-editorial text-[19px] font-medium tracking-tight">
                Pare
              </span>
            </Link>

            {/* Workspace selector */}
            {workspaces.length > 1 ? (
              <select
                aria-label="Active workspace"
                value={activeWorkspace.id}
                onChange={(e) => onSelectWorkspace(e.target.value)}
                className="max-w-[125px] truncate rounded-md border border-[var(--hairline)] bg-[var(--sheet)] px-2 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--hairline-strong)] focus:outline-none cursor-pointer sm:max-w-none sm:px-2.5"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="hidden sm:inline-block rounded-md border border-[var(--hairline)] bg-[var(--sheet)] px-2.5 py-1 text-xs text-[var(--ink-secondary)]">
                {activeWorkspace.name}
              </span>
            )}

            {/* Desktop primary navigation */}
            <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors no-underline ${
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
              className="pare-btn-primary text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
              <span className="hidden sm:inline font-mono-ledger text-[10px] opacity-75 ml-0.5">
                ⌘K
              </span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="pare-btn-ghost px-2"
              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={dark ? 'Paper (light) mode' : 'Charcoal (dark) mode'}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {!localMode && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="pare-btn-ghost px-2"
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
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)
            return (
              <Link
                key={item.to}
                to={item.to}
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
