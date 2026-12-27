import { useCallback, useEffect, useMemo, useState } from 'react'
import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router'
import { RotateCcw } from 'lucide-react'
import type {
  PriceHistoryRow,
  SubscriptionRow,
  SubscriptionStatus,
  WorkspaceRow,
} from '@/db/schema'
import type { CatalogService } from '@/lib/catalog'
import { BASELINE_FX_RATES_USD } from '@/lib/currencies'
import { createDemoDataset, type DemoDataset } from '@/lib/demo-data'
import { todayIso } from '@/lib/ledger'
import { generateClientId, type UpsertSubscriptionPayload } from '@/lib/offline-store'
import { getPublicSiteStatusFn } from '@/server/functions'
import { AppShell } from '@/components/AppShell'
import { QuickAddModal } from '@/components/QuickAddModal'
import { SubscriptionDrawer } from '@/components/SubscriptionDrawer'
import { PareContext, type ImportBatchItem, type PareAppData } from '@/components/pare-context'

const DEMO_STORAGE_KEY = 'pare-demo-sandbox-v1'

interface StoredDemoState {
  activeWorkspaceId: string
  workspaces: WorkspaceRow[]
  subscriptions: SubscriptionRow[]
  historyBySubId: Record<string, PriceHistoryRow[]>
}

function hydrateDates(raw: StoredDemoState): StoredDemoState {
  return {
    activeWorkspaceId: raw.activeWorkspaceId,
    workspaces: raw.workspaces.map((w) => ({
      ...w,
      createdAt: new Date(w.createdAt),
    })),
    subscriptions: raw.subscriptions.map((s) => ({
      ...s,
      createdAt: new Date(s.createdAt),
      updatedAt: new Date(s.updatedAt),
    })),
    historyBySubId: Object.fromEntries(
      Object.entries(raw.historyBySubId).map(([k, rows]) => [
        k,
        rows.map((r) => ({ ...r, createdAt: new Date(r.createdAt) })),
      ]),
    ),
  }
}

function makeFreshState(today: string): StoredDemoState {
  const ds: DemoDataset = createDemoDataset(today)
  return {
    activeWorkspaceId: ds.workspaces[0].id,
    workspaces: ds.workspaces,
    subscriptions: ds.subscriptions,
    historyBySubId: ds.historyBySubId,
  }
}

export const Route = createFileRoute('/demo')({
  loader: async () => {
    const status = await getPublicSiteStatusFn()
    if (!status.publicSite) {
      throw redirect({ to: '/login' })
    }
    return status
  },
  component: DemoLayoutComponent,
})

function DemoLayoutComponent() {
  const boot = Route.useLoaderData()
  const [referenceToday, setReferenceToday] = useState<string>(boot.serverToday || todayIso())
  const [appOrigin, setAppOrigin] = useState<string>(boot.appOrigin || 'http://localhost:3000')
  const [state, setState] = useState<StoredDemoState>(() =>
    makeFreshState(boot.serverToday || todayIso()),
  )
  const [hydrated, setHydrated] = useState(false)
  const [currencyOverride, setCurrencyOverride] = useState<string | null>(null)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingSub, setEditingSub] = useState<SubscriptionRow | null>(null)
  const [prefill, setPrefill] = useState<Partial<CatalogService> | null>(null)

  useEffect(() => {
    setReferenceToday(todayIso())
    setAppOrigin(window.location.origin)
    try {
      const saved = sessionStorage.getItem(DEMO_STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as StoredDemoState
        if (parsed?.workspaces?.length && Array.isArray(parsed.subscriptions)) {
          setState(hydrateDates(parsed))
        }
      }
    } catch {
      // ignore storage errors
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage quota errors
    }
  }, [state, hydrated])

  const activeWorkspace = useMemo(
    () => state.workspaces.find((w) => w.id === state.activeWorkspaceId) || state.workspaces[0],
    [state.workspaces, state.activeWorkspaceId],
  )

  const workspaceSubs = useMemo(
    () =>
      state.subscriptions
        .filter((s) => s.workspaceId === activeWorkspace.id)
        .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate)),
    [state.subscriptions, activeWorkspace.id],
  )

  const displayCurrency = currencyOverride || activeWorkspace.defaultCurrency

  const handleResetDemo = useCallback(() => {
    const fresh = makeFreshState(todayIso())
    setState(fresh)
    setCurrencyOverride(null)
    try {
      sessionStorage.removeItem(DEMO_STORAGE_KEY)
    } catch {
      // ignore
    }
  }, [])

  const saveSubscription = useCallback(
    async (
      input: Omit<UpsertSubscriptionPayload, 'id'>,
      existingId?: string,
    ): Promise<{ queuedOffline: boolean }> => {
      const now = new Date()
      const today = todayIso()
      setState((prev) => {
        const id = existingId || generateClientId('demo_sub')
        const existing = prev.subscriptions.find((s) => s.id === id)
        const nextRow: SubscriptionRow = {
          id,
          workspaceId: input.workspaceId,
          name: input.name,
          plan: input.plan ?? null,
          category: input.category,
          status: input.status,
          amountCents: input.amountCents,
          currency: input.currency,
          billingCycle: input.billingCycle,
          cycleDays: input.billingCycle === 'custom' ? input.cycleDays ?? 30 : null,
          splitCount: input.splitCount,
          paidBy: input.paidBy ?? null,
          nextRenewalDate: input.nextRenewalDate,
          startedDate: input.startedDate ?? existing?.startedDate ?? today,
          trialEndsDate: input.trialEndsDate ?? null,
          minimumTermEndDate: input.minimumTermEndDate ?? null,
          cancellationNoticeDays: input.cancellationNoticeDays ?? null,
          autopay: input.autopay,
          cancelUrl: input.cancelUrl ?? null,
          websiteUrl: input.websiteUrl ?? null,
          iconSlug: input.iconSlug ?? null,
          accentColor: input.accentColor ?? null,
          customerNumber: input.customerNumber ?? null,
          contractNumber: input.contractNumber ?? null,
          notes: input.notes ?? null,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        }

        const nextSubs = existing
          ? prev.subscriptions.map((s) => (s.id === id ? nextRow : s))
          : [...prev.subscriptions, nextRow]

        const nextHistory = { ...prev.historyBySubId }
        if (!existing) {
          nextHistory[id] = [
            {
              id: generateClientId('demo_ph'),
              subscriptionId: id,
              amountCents: input.amountCents,
              currency: input.currency,
              effectiveDate: input.startedDate ?? today,
              note: 'Initial price',
              createdAt: now,
            },
          ]
        } else if (
          existing.amountCents !== input.amountCents ||
          existing.currency !== input.currency
        ) {
          const current = nextHistory[id] ?? []
          nextHistory[id] = [
            {
              id: generateClientId('demo_ph'),
              subscriptionId: id,
              amountCents: input.amountCents,
              currency: input.currency,
              effectiveDate: today,
              note: input.priceChangeNote || 'Price updated',
              createdAt: now,
            },
            ...current,
          ]
        }

        return { ...prev, subscriptions: nextSubs, historyBySubId: nextHistory }
      })
      return { queuedOffline: false }
    },
    [],
  )

  const removeSubscription = useCallback(async (id: string): Promise<{ queuedOffline: boolean }> => {
    setState((prev) => {
      const nextHistory = { ...prev.historyBySubId }
      delete nextHistory[id]
      return {
        ...prev,
        subscriptions: prev.subscriptions.filter((s) => s.id !== id),
        historyBySubId: nextHistory,
      }
    })
    return { queuedOffline: false }
  }, [])

  const bulkSetStatus = useCallback(
    async (ids: string[], status: SubscriptionStatus): Promise<{ queuedOffline: boolean }> => {
      const idSet = new Set(ids)
      const now = new Date()
      setState((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.map((s) =>
          idSet.has(s.id) ? { ...s, status, updatedAt: now } : s,
        ),
      }))
      return { queuedOffline: false }
    },
    [],
  )

  const seedSample = useCallback(async () => {
    const fresh = createDemoDataset(todayIso())
    const sampleSubs = fresh.subscriptions
      .filter((s) => s.workspaceId === 'ws_demo_personal')
      .map((s) => ({
        ...s,
        id: generateClientId('demo_sub'),
        workspaceId: activeWorkspace.id,
      }))
    setState((prev) => ({
      ...prev,
      subscriptions: [...prev.subscriptions, ...sampleSubs],
    }))
  }, [activeWorkspace.id])

  const importBatch = useCallback(
    async (items: ImportBatchItem[], sourceLabel: string) => {
      const now = new Date()
      const today = todayIso()
      setState((prev) => {
        const addedSubs: SubscriptionRow[] = []
        const nextHistory = { ...prev.historyBySubId }
        for (const item of items) {
          const id = generateClientId('demo_sub')
          const effectiveStart = item.startedDate || today
          addedSubs.push({
            id,
            workspaceId: activeWorkspace.id,
            name: item.name,
            plan: item.plan,
            category: item.category,
            status: item.status,
            amountCents: item.amountCents,
            currency: item.currency,
            billingCycle: item.billingCycle,
            cycleDays: item.billingCycle === 'custom' ? item.cycleDays || 30 : null,
            splitCount: item.splitCount,
            paidBy: item.splitCount > 1 ? 'Shared' : null,
            nextRenewalDate: item.nextRenewalDate,
            startedDate: effectiveStart,
            trialEndsDate: item.trialEndsDate,
            minimumTermEndDate: item.minimumTermEndDate,
            cancellationNoticeDays: item.cancellationNoticeDays,
            autopay: item.autopay,
            cancelUrl: item.cancelUrl,
            websiteUrl: item.websiteUrl,
            iconSlug: item.iconSlug,
            accentColor: item.accentColor,
            customerNumber: item.customerNumber,
            contractNumber: item.contractNumber,
            notes: item.notes,
            createdAt: now,
            updatedAt: now,
          })
          nextHistory[id] = [
            {
              id: generateClientId('demo_ph'),
              subscriptionId: id,
              amountCents: item.amountCents,
              currency: item.currency,
              effectiveDate: effectiveStart,
              note: sourceLabel,
              createdAt: now,
            },
          ]
        }
        return {
          ...prev,
          subscriptions: [...prev.subscriptions, ...addedSubs],
          historyBySubId: nextHistory,
        }
      })
      return { importedCount: items.length }
    },
    [activeWorkspace.id],
  )

  const updateWorkspace = useCallback(
    async (params: {
      name: string
      defaultCurrency: string
      dateFormat: WorkspaceRow['dateFormat']
    }) => {
      setState((prev) => ({
        ...prev,
        workspaces: prev.workspaces.map((w) =>
          w.id === activeWorkspace.id
            ? {
                ...w,
                name: params.name.trim() || w.name,
                defaultCurrency: params.defaultCurrency,
                dateFormat: params.dateFormat,
              }
            : w,
        ),
      }))
      setCurrencyOverride(null)
    },
    [activeWorkspace.id],
  )

  const createWorkspace = useCallback(
    async (name: string) => {
      const id = generateClientId('ws_demo')
      const row: WorkspaceRow = {
        id,
        name: name.trim(),
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'workspace',
        type: 'household',
        defaultCurrency: activeWorkspace.defaultCurrency,
        dateFormat: activeWorkspace.dateFormat,
        calendarToken: 'cal_demo_preview_only',
        createdBy: 'usr_demo',
        createdAt: new Date(),
      }
      setState((prev) => ({
        ...prev,
        workspaces: [...prev.workspaces, row],
        activeWorkspaceId: id,
      }))
      setCurrencyOverride(null)
    },
    [activeWorkspace.defaultCurrency, activeWorkspace.dateFormat],
  )

  const clearWorkspace = useCallback(async () => {
    setState((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.filter((s) => s.workspaceId !== activeWorkspace.id),
    }))
  }, [activeWorkspace.id])

  const selectWorkspace = useCallback((workspaceId: string) => {
    setCurrencyOverride(null)
    setState((prev) => ({ ...prev, activeWorkspaceId: workspaceId }))
  }, [])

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
    localMode: false,
    demoMode: true,
    basePath: '/demo',
    appOrigin,
    referenceToday,
    user: { id: 'usr_demo', name: 'Demo', email: 'demo@pare.local' },
    workspaces: state.workspaces,
    activeWorkspace,
    subscriptions: workspaceSubs,
    historyBySubId: state.historyBySubId,
    fxRates: BASELINE_FX_RATES_USD,
    fxUpdatedAt: null,
    notificationChannels: [],
    apiKeys: [],
    displayCurrency,
    setDisplayCurrency: setCurrencyOverride,
    isOnline: true,
    fromOfflineCache: false,
    pendingSyncCount: 0,
    syncStatus: 'idle',
    syncError: null,
    syncNow: async () => undefined,
    saveSubscription,
    removeSubscription,
    bulkSetStatus,
    seedSample,
    importBatch,
    updateWorkspace,
    createWorkspace,
    clearWorkspace,
    refresh: async () => undefined,
    openQuickAdd,
    openNewDrawer,
    openEditDrawer,
    selectWorkspace,
  }

  const demoBanner = (
    <div className="border-b border-[var(--pine-border)] bg-[var(--pine-soft)] text-xs text-[var(--pine)]">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
        <span className="font-medium">
          Interactive demo · edits stay in your browser
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1 font-medium hover:underline underline-offset-2 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
          <Link to="/" hash="self-host" className="font-medium no-underline hover:underline underline-offset-2">
            Self-host
          </Link>
          <Link to="/login" className="font-medium no-underline hover:underline underline-offset-2">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  )

  return (
    <PareContext.Provider value={ctxValue}>
      <AppShell
        workspaces={state.workspaces}
        activeWorkspace={activeWorkspace}
        localMode={false}
        demoMode
        basePath="/demo"
        topBanner={demoBanner}
        userEmail="demo@pare.local"
        isOnline
        pendingSyncCount={0}
        syncStatus="idle"
        onSyncNow={async () => undefined}
        onSelectWorkspace={selectWorkspace}
        onOpenQuickAdd={openQuickAdd}
      >
        <Outlet />
      </AppShell>

      <QuickAddModal
        open={quickAddOpen}
        workspaceId={activeWorkspace.id}
        defaultCurrency={activeWorkspace.defaultCurrency}
        dateFormat={activeWorkspace.dateFormat}
        onClose={() => setQuickAddOpen(false)}
        onOpenManualForm={openNewDrawer}
      />

      <SubscriptionDrawer
        open={drawerOpen}
        workspaceId={activeWorkspace.id}
        defaultCurrency={activeWorkspace.defaultCurrency}
        dateFormat={activeWorkspace.dateFormat}
        subscription={editingSub}
        history={editingSub ? state.historyBySubId[editingSub.id] ?? [] : []}
        prefill={prefill}
        onClose={() => setDrawerOpen(false)}
      />
    </PareContext.Provider>
  )
}
