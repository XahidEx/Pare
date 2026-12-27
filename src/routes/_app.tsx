import { useCallback, useEffect, useMemo, useState } from 'react'
import { createFileRoute, Outlet, redirect, useRouter } from '@tanstack/react-router'
import type { SubscriptionRow, SubscriptionStatus } from '@/db/schema'
import type { CatalogService } from '@/lib/catalog'
import { todayIso } from '@/lib/ledger'
import {
  applyOutboxToData,
  enqueueOfflineMutation,
  flushOfflineOutbox,
  generateClientId,
  isLikelyNetworkError,
  loadCachedSnapshot,
  loadOutbox,
  saveCachedSnapshot,
  type OfflineMutation,
  type UpsertSubscriptionPayload,
} from '@/lib/offline-store'
import {
  bulkUpdateStatusFn,
  createSubscriptionFn,
  deleteSubscriptionFn,
  getAppBootstrapFn,
  updateSubscriptionFn,
} from '@/server/functions'
import { AppShell } from '@/components/AppShell'
import { HomePage } from '@/components/HomePage'
import { QuickAddModal } from '@/components/QuickAddModal'
import { SubscriptionDrawer } from '@/components/SubscriptionDrawer'
import { PareContext, type PareAppData } from '@/components/pare-context'

export const Route = createFileRoute('/_app')({
  loader: async ({ location }) => {
    try {
      const boot = await getAppBootstrapFn()
      if (boot.state !== 'ready') {
        if (boot.publicSite && (location.pathname === '/' || location.pathname === '')) {
          return {
            state: 'public_home' as const,
            serverToday: boot.serverToday,
            appOrigin: boot.appOrigin,
          }
        }
        if (boot.state === 'needs_setup') throw redirect({ to: '/setup' })
        throw redirect({ to: '/login' })
      }
      return { ...boot, fromOfflineCache: false }
    } catch (err) {
      // Preserve TanStack Router redirects
      if (err && typeof err === 'object' && 'options' in err) throw err
      // On client offline/unreachable server, seamlessly boot from IndexedDB mirror
      if (typeof window !== 'undefined') {
        const cached = await loadCachedSnapshot()
        if (cached) {
          return { ...cached, fromOfflineCache: true }
        }
      }
      throw err
    }
  },
  component: PareRouteEntry,
})

function PareRouteEntry() {
  const boot = Route.useLoaderData()
  if (boot.state === 'public_home') {
    return <HomePage serverToday={boot.serverToday} />
  }
  return <PareLayoutComponent boot={boot} />
}

type ReadyBootData = Exclude<ReturnType<typeof Route.useLoaderData>, { state: 'public_home' }>

function PareLayoutComponent({ boot }: { boot: ReadyBootData }) {
  const router = useRouter()

  const [currencyOverride, setCurrencyOverride] = useState<string | null>(null)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingSub, setEditingSub] = useState<SubscriptionRow | null>(null)
  const [prefill, setPrefill] = useState<Partial<CatalogService> | null>(null)

  const [isOnline, setIsOnline] = useState<boolean>(true)
  const [outbox, setOutbox] = useState<OfflineMutation[]>([])
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'error'>('idle')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [referenceToday, setReferenceToday] = useState<string>(
    boot.serverToday || todayIso(),
  )
  const [appOrigin, setAppOrigin] = useState<string>(
    boot.appOrigin || 'http://localhost:3000',
  )

  useEffect(() => {
    setReferenceToday(todayIso())
    setAppOrigin(window.location.origin)
  }, [])

  const displayCurrency = currencyOverride || boot.activeWorkspace.defaultCurrency

  // Persist fresh server snapshots to IndexedDB for instant offline reads
  useEffect(() => {
    if (!boot.fromOfflineCache) {
      const { fromOfflineCache: _, ...snapshot } = boot
      void saveCachedSnapshot(snapshot)
    }
  }, [boot])

  // Load any persisted offline mutations on mount
  useEffect(() => {
    void loadOutbox().then(setOutbox)
  }, [])

  const refresh = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    try {
      await router.invalidate()
    } catch {
      // Ignore refresh failure when server is temporarily unreachable
    }
  }, [router])

  const syncNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false)
      return
    }
    const current = await loadOutbox()
    if (current.length === 0) {
      setOutbox([])
      setSyncStatus('idle')
      setSyncError(null)
      return
    }

    setSyncStatus('syncing')
    setSyncError(null)
    const res = await flushOfflineOutbox()
    setOutbox(res.remaining)

    if (res.error) {
      setSyncStatus('error')
      setSyncError(res.error)
      return
    }

    setSyncStatus('idle')
    if (res.syncedCount > 0) {
      await refresh()
    }
  }, [refresh])

  // Track connectivity & automatically flush queued edits on reconnect / tab focus
  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleOnline = () => {
      setIsOnline(true)
      void syncNow()
    }
    const handleOffline = () => {
      setIsOnline(false)
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNow()
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)

    // Sync live online status after hydration so SSR & first client render match
    setIsOnline(navigator.onLine)

    // Attempt initial flush on load if online and pending items exist
    if (navigator.onLine) {
      void syncNow()
    }

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [syncNow])

  // Deterministically overlay queued offline changes onto workspace data
  const merged = useMemo(
    () =>
      applyOutboxToData(
        boot.activeWorkspace.id,
        boot.subscriptions,
        boot.historyBySubId,
        outbox,
      ),
    [boot.activeWorkspace.id, boot.subscriptions, boot.historyBySubId, outbox],
  )

  const saveSubscription = useCallback(
    async (
      input: Omit<UpsertSubscriptionPayload, 'id'>,
      existingId?: string,
    ): Promise<{ queuedOffline: boolean }> => {
      const onlineNow = typeof navigator === 'undefined' || navigator.onLine
      if (onlineNow) {
        try {
          if (existingId) {
            await updateSubscriptionFn({ data: { ...input, id: existingId } })
          } else {
            await createSubscriptionFn({ data: input })
          }
          await refresh()
          return { queuedOffline: false }
        } catch (err) {
          if (!isLikelyNetworkError(err)) throw err
          setIsOnline(false)
        }
      }

      const next = await enqueueOfflineMutation({
        opId: generateClientId('op'),
        workspaceId: input.workspaceId,
        kind: 'upsert_subscription',
        clientUpdatedAt: Date.now(),
        payload: {
          ...input,
          id: existingId || generateClientId('sub'),
        },
      })
      setOutbox(next)
      return { queuedOffline: true }
    },
    [refresh],
  )

  const removeSubscription = useCallback(
    async (id: string): Promise<{ queuedOffline: boolean }> => {
      const workspaceId = boot.activeWorkspace.id
      const onlineNow = typeof navigator === 'undefined' || navigator.onLine
      if (onlineNow) {
        try {
          await deleteSubscriptionFn({ data: { workspaceId, id } })
          await refresh()
          return { queuedOffline: false }
        } catch (err) {
          if (!isLikelyNetworkError(err)) throw err
          setIsOnline(false)
        }
      }

      const next = await enqueueOfflineMutation({
        opId: generateClientId('op'),
        workspaceId,
        kind: 'delete_subscription',
        clientUpdatedAt: Date.now(),
        payload: { id },
      })
      setOutbox(next)
      return { queuedOffline: true }
    },
    [boot.activeWorkspace.id, refresh],
  )

  const bulkSetStatus = useCallback(
    async (ids: string[], status: SubscriptionStatus): Promise<{ queuedOffline: boolean }> => {
      const workspaceId = boot.activeWorkspace.id
      const onlineNow = typeof navigator === 'undefined' || navigator.onLine
      if (onlineNow) {
        try {
          await bulkUpdateStatusFn({ data: { workspaceId, ids, status } })
          await refresh()
          return { queuedOffline: false }
        } catch (err) {
          if (!isLikelyNetworkError(err)) throw err
          setIsOnline(false)
        }
      }

      const next = await enqueueOfflineMutation({
        opId: generateClientId('op'),
        workspaceId,
        kind: 'bulk_status',
        clientUpdatedAt: Date.now(),
        payload: { ids, status },
      })
      setOutbox(next)
      return { queuedOffline: true }
    },
    [boot.activeWorkspace.id, refresh],
  )

  const selectWorkspace = useCallback(
    (workspaceId: string) => {
      document.cookie = `pare_ws=${encodeURIComponent(workspaceId)}; path=/; max-age=31536000; SameSite=Lax`
      setCurrencyOverride(null)
      void router.invalidate()
    },
    [router],
  )

  const openQuickAdd = useCallback(() => setQuickAddOpen(true), [])

  const openNewDrawer = useCallback((p?: Partial<CatalogService>) => {
    setEditingSub(null)
    setPrefill(p ?? null)
    setDrawerOpen(true)
  }, [])

  const openEditDrawer = useCallback((sub: SubscriptionRow) => {
    setEditingSub(sub)
    setPrefill(null)
    setDrawerOpen(true)
  }, [])

  const ctxValue: PareAppData = {
    localMode: boot.localMode,
    appOrigin,
    referenceToday,
    user: boot.user,
    workspaces: boot.workspaces,
    activeWorkspace: boot.activeWorkspace,
    subscriptions: merged.subscriptions,
    historyBySubId: merged.historyBySubId,
    fxRates: boot.fxRates,
    fxUpdatedAt: boot.fxUpdatedAt,
    notificationChannels: boot.notificationChannels,
    apiKeys: boot.apiKeys,
    displayCurrency,
    setDisplayCurrency: setCurrencyOverride,
    isOnline,
    fromOfflineCache: boot.fromOfflineCache,
    pendingSyncCount: outbox.length,
    syncStatus,
    syncError,
    syncNow,
    saveSubscription,
    removeSubscription,
    bulkSetStatus,
    refresh,
    openQuickAdd,
    openNewDrawer,
    openEditDrawer,
    selectWorkspace,
  }

  return (
    <PareContext.Provider value={ctxValue}>
      <AppShell
        workspaces={boot.workspaces}
        activeWorkspace={boot.activeWorkspace}
        localMode={boot.localMode}
        userEmail={boot.user.email}
        isOnline={isOnline}
        pendingSyncCount={outbox.length}
        syncStatus={syncStatus}
        onSyncNow={syncNow}
        onSelectWorkspace={selectWorkspace}
        onOpenQuickAdd={openQuickAdd}
      >
        <Outlet />
      </AppShell>

      <QuickAddModal
        open={quickAddOpen}
        workspaceId={boot.activeWorkspace.id}
        defaultCurrency={boot.activeWorkspace.defaultCurrency}
        dateFormat={boot.activeWorkspace.dateFormat}
        onClose={() => setQuickAddOpen(false)}
        onOpenManualForm={openNewDrawer}
      />

      <SubscriptionDrawer
        open={drawerOpen}
        workspaceId={boot.activeWorkspace.id}
        defaultCurrency={boot.activeWorkspace.defaultCurrency}
        dateFormat={boot.activeWorkspace.dateFormat}
        subscription={editingSub}
        history={editingSub ? merged.historyBySubId[editingSub.id] ?? [] : []}
        prefill={prefill}
        onClose={() => setDrawerOpen(false)}
      />
    </PareContext.Provider>
  )
}
