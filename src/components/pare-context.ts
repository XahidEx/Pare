import { createContext, useContext } from 'react'
import type {
  NotificationChannelRow,
  PriceHistoryRow,
  SubscriptionRow,
  SubscriptionStatus,
  WorkspaceRow,
} from '@/db/schema'
import type { CatalogService } from '@/lib/catalog'
import type { UpsertSubscriptionPayload } from '@/lib/offline-store'

export interface PareAppData {
  localMode: boolean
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
  // Offline-capable mutations
  saveSubscription: (
    input: Omit<UpsertSubscriptionPayload, 'id'>,
    existingId?: string,
  ) => Promise<{ queuedOffline: boolean }>
  removeSubscription: (id: string) => Promise<{ queuedOffline: boolean }>
  bulkSetStatus: (
    ids: string[],
    status: SubscriptionStatus,
  ) => Promise<{ queuedOffline: boolean }>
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
  if (!ctx) throw new Error('usePareApp must be used inside /_app layout')
  return ctx
}
