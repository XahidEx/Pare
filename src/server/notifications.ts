import crypto from 'node:crypto'
import { Cron } from 'croner'
import { eq } from 'drizzle-orm'
import nodemailer from 'nodemailer'
import { db, ensureDatabase } from '@/db'
import {
  notificationChannels,
  notificationLog,
  subscriptions,
  type NotificationChannelRow,
} from '@/db/schema'
import { formatMoney } from '@/lib/currencies'
import { daysUntil, effectiveShareCents, getCancelNoticeDeadline, todayIso } from '@/lib/ledger'

export interface NotificationResult {
  ok: boolean
  detail: string
}

export async function dispatchNotification(
  channel: NotificationChannelRow,
  title: string,
  body: string,
): Promise<NotificationResult> {
  let config: Record<string, string> = {}
  try {
    config = JSON.parse(channel.configJson) as Record<string, string>
  } catch {
    return { ok: false, detail: 'Invalid channel configuration JSON' }
  }

  try {
    if (channel.type === 'ntfy') {
      const server = (config.serverUrl || 'https://ntfy.sh').replace(/\/+$/, '')
      const topic = config.topic?.trim()
      if (!topic) return { ok: false, detail: 'Missing ntfy topic' }
      const headers: Record<string, string> = {
        Title: title,
        Tags: 'credit_card',
      }
      if (config.token) headers.Authorization = `Bearer ${config.token}`
      const res = await fetch(`${server}/${encodeURIComponent(topic)}`, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(8000),
      })
      return {
        ok: res.ok,
        detail: res.ok ? `Sent via ntfy (${topic})` : `ntfy returned HTTP ${res.status}`,
      }
    }

    if (channel.type === 'gotify') {
      const server = (config.serverUrl || '').replace(/\/+$/, '')
      const token = config.token?.trim()
      if (!server || !token) return { ok: false, detail: 'Missing Gotify server URL or app token' }
      const res = await fetch(`${server}/message?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, message: body, priority: 5 }),
        signal: AbortSignal.timeout(8000),
      })
      return {
        ok: res.ok,
        detail: res.ok ? 'Sent via Gotify' : `Gotify returned HTTP ${res.status}`,
      }
    }

    if (channel.type === 'pushover') {
      const appToken = config.appToken?.trim()
      const userKey = config.userKey?.trim()
      if (!appToken || !userKey) {
        return { ok: false, detail: 'Missing Pushover appToken or userKey' }
      }
      const form = new URLSearchParams({
        token: appToken,
        user: userKey,
        title,
        message: body,
      })
      const res = await fetch('https://api.pushover.net/1/messages.json', {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(8000),
      })
      return {
        ok: res.ok,
        detail: res.ok ? 'Sent via Pushover' : `Pushover returned HTTP ${res.status}`,
      }
    }

    if (channel.type === 'webhook') {
      const url = config.url?.trim()
      if (!url) return { ok: false, detail: 'Missing webhook URL' }
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: `**${title}**\n${body}`,
          text: `*${title}*\n${body}`,
          title,
          message: body,
          source: 'pare',
        }),
        signal: AbortSignal.timeout(8000),
      })
      return {
        ok: res.ok,
        detail: res.ok ? 'Webhook delivered' : `Webhook returned HTTP ${res.status}`,
      }
    }

    if (channel.type === 'email') {
      if (!config.to?.trim()) {
        return { ok: false, detail: 'Missing recipient email address' }
      }

      // Standard SMTP (e.g. smtp://user:pass@smtp.fastmail.com:465 or host field)
      if (config.smtpUrl?.trim() || config.smtpHost?.trim()) {
        const transporter = config.smtpUrl?.trim()
          ? nodemailer.createTransport(config.smtpUrl.trim())
          : nodemailer.createTransport({
              host: config.smtpHost.trim(),
              port: Number(config.smtpPort) || 587,
              secure: Number(config.smtpPort) === 465,
              auth:
                config.smtpUser && config.smtpPass
                  ? { user: config.smtpUser, pass: config.smtpPass }
                  : undefined,
            })

        await transporter.sendMail({
          from: config.from?.trim() || config.smtpUser?.trim() || 'Pare <notifications@pare.local>',
          to: config.to.trim(),
          subject: title,
          text: body,
        })
        return { ok: true, detail: `Sent via SMTP to ${config.to.trim()}` }
      }

      // Resend API fallback
      if (config.resendApiKey?.trim()) {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.resendApiKey.trim()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: config.from?.trim() || 'Pare <notifications@pare.local>',
            to: [config.to.trim()],
            subject: title,
            text: body,
          }),
          signal: AbortSignal.timeout(8000),
        })
        return {
          ok: res.ok,
          detail: res.ok ? `Sent via Resend to ${config.to.trim()}` : `Resend returned HTTP ${res.status}`,
        }
      }

      return {
        ok: false,
        detail: 'Provide either an SMTP URL (smtp://...) or a Resend API key',
      }
    }

    return { ok: false, detail: `Unsupported channel type: ${channel.type}` }
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : 'Notification dispatch failed',
    }
  }
}

export async function runDueRenewalDigest(): Promise<void> {
  await ensureDatabase()
  const channels = await db
    .select()
    .from(notificationChannels)
    .where(eq(notificationChannels.enabled, true))
  if (channels.length === 0) return

  const today = todayIso()

  for (const ch of channels) {
    const subs = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.workspaceId, ch.workspaceId))

    const existingLogs = await db
      .select({ dedupeKey: notificationLog.dedupeKey })
      .from(notificationLog)
      .where(eq(notificationLog.channelId, ch.id))
    const alreadySent = new Set(existingLogs.map((l) => l.dedupeKey))

    const pendingAlerts: { key: string; line: string }[] = []

    for (const sub of subs) {
      if (sub.status !== 'active' && sub.status !== 'trial') continue
      const share = formatMoney(effectiveShareCents(sub), sub.currency)

      const renewalDays = daysUntil(sub.nextRenewalDate, today)
      if (renewalDays === ch.daysBefore) {
        const key = `${ch.id}:${sub.id}:renewal:${sub.nextRenewalDate}:${renewalDays}`
        if (!alreadySent.has(key)) {
          pendingAlerts.push({
            key,
            line: `${sub.name} renews in ${renewalDays}d (${sub.nextRenewalDate}) — ${share}`,
          })
        }
      }

      if (ch.notifyTrials && sub.status === 'trial' && sub.trialEndsDate) {
        const trialDays = daysUntil(sub.trialEndsDate, today)
        if (trialDays === 1 || trialDays === 3) {
          const key = `${ch.id}:${sub.id}:trial:${sub.trialEndsDate}:${trialDays}`
          if (!alreadySent.has(key)) {
            pendingAlerts.push({
              key,
              line: `Trial ending: ${sub.name} converts in ${trialDays}d (${sub.trialEndsDate}) — ${share}`,
            })
          }
        }
      }

      if (ch.notifyCancelDeadlines) {
        const dl = getCancelNoticeDeadline(sub)
        if (dl) {
          const dlDays = daysUntil(dl, today)
          if (dlDays === 3 || dlDays === 7) {
            const key = `${ch.id}:${sub.id}:cancel:${dl}:${dlDays}`
            if (!alreadySent.has(key)) {
              pendingAlerts.push({
                key,
                line: `Cancel deadline: ${sub.name} notice due in ${dlDays}d (${dl})`,
              })
            }
          }
        }
      }
    }

    if (pendingAlerts.length > 0) {
      const res = await dispatchNotification(
        ch,
        `Pare · ${pendingAlerts.length} upcoming renewal${pendingAlerts.length > 1 ? 's' : ''}`,
        pendingAlerts.map((a) => a.line).join('\n'),
      )

      if (res.ok) {
        const now = new Date()
        for (const alert of pendingAlerts) {
          await db
            .insert(notificationLog)
            .values({
              id: `nl_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
              channelId: ch.id,
              dedupeKey: alert.key,
              sentAt: now,
            })
            .onConflictDoNothing()
        }
      }
    }
  }
}

let activeJob: Cron | null = null

export function ensureSchedulerStarted(): void {
  if (activeJob) return
  activeJob = new Cron('0 8 * * *', () => {
    void runDueRenewalDigest().catch((err) => {
      console.error('[pare] scheduled reminder run failed:', err)
    })
  })

  const stop = () => {
    if (activeJob) {
      activeJob.stop()
      activeJob = null
    }
  }
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
}
