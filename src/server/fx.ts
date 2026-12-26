import { db, ensureDatabase } from '@/db'
import { fxRates } from '@/db/schema'
import { BASELINE_FX_RATES_USD } from '@/lib/currencies'

export async function getFxRatesMap(): Promise<{
  rates: Record<string, number>
  updatedAt: string | null
}> {
  await ensureDatabase()
  const rows = await db.select().from(fxRates)
  const rates: Record<string, number> = { ...BASELINE_FX_RATES_USD }
  let latestMs = 0

  for (const row of rows) {
    rates[row.currency] = row.rate
    const ms = row.updatedAt instanceof Date ? row.updatedAt.getTime() : Number(row.updatedAt) * 1000
    if (ms > latestMs) latestMs = ms
  }

  return {
    rates,
    updatedAt: latestMs > 0 ? new Date(latestMs).toISOString() : null,
  }
}

export async function syncFxRatesFromFrankfurter(): Promise<{
  updatedCount: number
  updatedAt: string
}> {
  await ensureDatabase()

  // Free ECB-backed FX endpoint (no API key needed)
  const response = await fetch('https://api.frankfurter.dev/v1/latest?base=USD', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  })

  if (!response.ok) {
    throw new Error(`Exchange rate provider returned HTTP ${response.status}`)
  }

  const payload = (await response.json()) as {
    base?: string
    rates?: Record<string, number>
  }

  if (!payload.rates || typeof payload.rates !== 'object') {
    throw new Error('Unexpected exchange rate payload')
  }

  const now = new Date()
  const merged: Record<string, number> = { USD: 1, ...payload.rates }
  let updatedCount = 0

  for (const [currency, rate] of Object.entries(merged)) {
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) continue
    await db
      .insert(fxRates)
      .values({ currency, rate, updatedAt: now })
      .onConflictDoUpdate({
        target: fxRates.currency,
        set: { rate, updatedAt: now },
      })
    updatedCount++
  }

  return { updatedCount, updatedAt: now.toISOString() }
}
