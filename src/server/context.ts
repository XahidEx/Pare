import crypto from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { db, ensureDatabase } from '@/db'
import {
  apiKeys,
  user as userTable,
  workspaceMembers,
  workspaces,
  type WorkspaceRow,
} from '@/db/schema'
import { auth, generateToken, hashApiKey, isLocalMode } from '@/lib/auth'
import { seedSampleSubscriptions } from './seed'
import { ensureSchedulerStarted } from './notifications'

export interface AuthUserSummary {
  id: string
  name: string
  email: string
}

export interface RequestAuthContext {
  user: AuthUserSummary
  workspaces: WorkspaceRow[]
  activeWorkspace: WorkspaceRow
  viaApiKey: boolean
  localMode: boolean
}

const LOCAL_USER_ID = 'usr_local_owner'

export async function getUserCount(): Promise<number> {
  await ensureDatabase()
  const rows = await db.select({ count: sql<number>`count(*)` }).from(userTable)
  return Number(rows[0]?.count ?? 0)
}

export async function createWorkspaceForUser(params: {
  userId: string
  name: string
  type: 'personal' | 'household'
  defaultCurrency?: string
}): Promise<WorkspaceRow> {
  await ensureDatabase()
  const id = `ws_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
  const baseSlug = params.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const slug = `${baseSlug || 'ledger'}-${id.slice(-4)}`
  const now = new Date()

  const row: WorkspaceRow = {
    id,
    name: params.name.trim(),
    slug,
    type: params.type,
    defaultCurrency: params.defaultCurrency || process.env.PARE_DEFAULT_CURRENCY || 'USD',
    dateFormat: 'MMM d, yyyy',
    calendarToken: generateToken('cal_', 18),
    createdBy: params.userId,
    createdAt: now,
  }

  await db.insert(workspaces).values(row)
  await db.insert(workspaceMembers).values({
    id: `wm_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    workspaceId: id,
    userId: params.userId,
    role: 'owner',
    createdAt: now,
  })

  return row
}

export async function getWorkspacesForUser(userId: string): Promise<WorkspaceRow[]> {
  await ensureDatabase()
  const memberships = await db
    .select({ workspace: workspaces })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, userId))

  return memberships.map((m) => m.workspace)
}

export async function ensureLocalModeAccount(): Promise<{
  user: AuthUserSummary
  workspaces: WorkspaceRow[]
}> {
  await ensureDatabase()
  const existing = await db
    .select()
    .from(userTable)
    .where(eq(userTable.id, LOCAL_USER_ID))
    .limit(1)

  if (existing.length === 0) {
    const now = new Date()
    await db.insert(userTable).values({
      id: LOCAL_USER_ID,
      name: 'Local Owner',
      email: 'owner@pare.local',
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    })
  }

  let list = await getWorkspacesForUser(LOCAL_USER_ID)
  if (list.length === 0) {
    const personal = await createWorkspaceForUser({
      userId: LOCAL_USER_ID,
      name: 'Personal',
      type: 'personal',
    })
    const household = await createWorkspaceForUser({
      userId: LOCAL_USER_ID,
      name: 'Household',
      type: 'household',
    })
    if (process.env.PARE_SEED_DEMO === 'true') {
      await seedSampleSubscriptions(personal.id)
    }
    list = [personal, household]
  }

  return {
    user: { id: LOCAL_USER_ID, name: 'Local Owner', email: 'owner@pare.local' },
    workspaces: list,
  }
}

export async function resolveAuthFromHeaders(
  headers: Headers,
  requestedWorkspaceId?: string | null,
): Promise<RequestAuthContext | null> {
  await ensureDatabase()
  ensureSchedulerStarted()

  // 1. Check Bearer API key (REST API / MCP)
  const authHeader = headers.get('authorization') || ''
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const rawKey = authHeader.slice(7).trim()
    if (rawKey.startsWith('pare_')) {
      const hash = hashApiKey(rawKey)
      const found = await db
        .select({
          key: apiKeys,
          ws: workspaces,
          u: userTable,
        })
        .from(apiKeys)
        .innerJoin(workspaces, eq(apiKeys.workspaceId, workspaces.id))
        .innerJoin(userTable, eq(apiKeys.userId, userTable.id))
        .where(eq(apiKeys.keyHash, hash))
        .limit(1)

      if (found.length > 0) {
        const entry = found[0]
        await db
          .update(apiKeys)
          .set({ lastUsedAt: new Date() })
          .where(eq(apiKeys.id, entry.key.id))

        return {
          user: { id: entry.u.id, name: entry.u.name, email: entry.u.email },
          workspaces: [entry.ws],
          activeWorkspace: entry.ws,
          viaApiKey: true,
          localMode: false,
        }
      }
      return null
    }
  }

  // 2. Check Better Auth session cookie
  const sessionRes = await auth.api.getSession({ headers })
  if (sessionRes?.user) {
    let wsList = await getWorkspacesForUser(sessionRes.user.id)
    if (wsList.length === 0) {
      const ws = await createWorkspaceForUser({
        userId: sessionRes.user.id,
        name: 'Personal',
        type: 'personal',
      })
      wsList = [ws]
    }
    const activeWorkspace =
      (requestedWorkspaceId && wsList.find((w) => w.id === requestedWorkspaceId)) || wsList[0]

    return {
      user: {
        id: sessionRes.user.id,
        name: sessionRes.user.name,
        email: sessionRes.user.email,
      },
      workspaces: wsList,
      activeWorkspace,
      viaApiKey: false,
      localMode: false,
    }
  }

  // 3. Explicit single-user local mode (homelab / Tailscale / dev)
  if (isLocalMode()) {
    const local = await ensureLocalModeAccount()
    const activeWorkspace =
      (requestedWorkspaceId && local.workspaces.find((w) => w.id === requestedWorkspaceId)) ||
      local.workspaces[0]

    return {
      user: local.user,
      workspaces: local.workspaces,
      activeWorkspace,
      viaApiKey: false,
      localMode: true,
    }
  }

  return null
}
