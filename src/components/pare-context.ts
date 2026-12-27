import { createContext, useContext } from 'react'
import type {
  BillingCycle,
  NotificationChannelRow,
  PriceHistoryRow,
  SubscriptionRow,
  SubscriptionStatus,
  WorkspaceRow,
} from '@/db/schema'
import type { CatalogService } from '@/lib/catalog'
import type { UpsertSubscriptionPayload } from '@/lib/offline-store'

export interface ImportBatchItem {
  name: string
  plan: string | null
  category: string
  status: SubscriptionStatus
  amountCents: number
  currency: string
  billingCycle: BillingCycle
  cycleDays: number | null
  splitCount: number
  nextRenewalDate: string
  startedDate: string | null
  trialEndsDate: string | null
  minimumTermEndDate: string | null
  cancellationNoticeDays: number | null
  autopay: boolean
  cancelUrl: string | null
  websiteUrl: string | null
  accentColor: string | null
  iconSlug: string | null
  customerNumber: string | null
  contractNumber: string | null
  notes: string | null
}

export interface PareAppData {
  localMode: boolean
  demoMode?: boolean
  basePath?: '' | '/demo'
  appOrigin: string
  referenceToday: string
  user: { id: string; name: string; email: string }
  workspaces: WorkspaceRow[]
  activeWorkspace: WorkspaceRow
  subscriptions: SubscriptionRow[]
  historyBySubId: Record<string, PriceHistoryRow[]>
  fxRates: Record<string, number>
  fxUpdatedAt: string | null
  notificationChannels: NotificationChannelRow[]
  apiKeys: {
    id: string
    name: string
    keyPrefix: string
    lastUsedAt: Date | null
    createdAt: Date
  }[]
  displayCurrency: string
  setDisplayCurrency: (code: string) => void
  // Offline & Sync state
  isOnline: boolean
  fromOfflineCache: boolean
  pendingSyncCount: number
  syncStatus: 'idle' | 'syncing' | 'error'
  syncError: string | null
  syncNow: () => Promise<void>
  // Mutations
  saveSubscription: (
    input: Omit<UpsertSubscriptionPayload, 'id'>,
    existingId?: string,
  ) => Promise<{ queuedOffline: boolean }>
  removeSubscription: (id: string) => Promise<{ queuedOffline: boolean }>
  bulkSetStatus: (
    ids: string[],
    status: SubscriptionStatus,
  ) => Promise<{ queuedOffline: boolean }>
  seedSample?: () => Promise<void>
  importBatch?: (items: ImportBatchItem[], sourceLabel: string) => Promise<{ importedCount: number }>
  updateWorkspace?: (params: {
    name: string
    defaultCurrency: string
    dateFormat: WorkspaceRow['dateFormat']
  }) => Promise<void>
  createWorkspace?: (name: string) => Promise<void>
  clearWorkspace?: () => Promise<void>
  // UI actions
  refresh: () => Promise<void>
  openQuickAdd: () => void
  openNewDrawer: (prefill?: Partial<CatalogService>) => void
  openEditDrawer: (sub: SubscriptionRow) => void
  selectWorkspace: (workspaceId: string) => void
}

export const PareContext = createContext<PareAppData | null>(null)

export function usePareApp(): PareAppData {
  const ctx = useContext(PareContext)
  if (!ctx) throw new Error('usePareApp must be used inside Pare layout')
  return ctx
}
