import type { BillingCycle } from '@/db/schema'
import { matchCatalogService } from './catalog'
import { advanceRenewalDate, daysUntil, todayIso } from './ledger'

export interface ParsedTransaction {
  date: string // YYYY-MM-DD
  merchant: string
  normalizedMerchant: string
  amountCents: number
}

export interface DetectedRecurringCharge {
  id: string
  merchant: string
  suggestedName: string
  category: string
  amountCents: number
  currency: string
  billingCycle: BillingCycle
  occurrences: number
  lastChargeDate: string
  nextRenewalDate: string
  confidence: 'high' | 'medium'
  cancelUrl: string | null
  websiteUrl: string | null
  accentColor: string | null
  iconSlug: string | null
}

function normalizeMerchant(raw: string): string {
  return raw
    .replace(/\b(POS|ACH|DEBIT|CARD|PURCHASE|RECURRING|AUTOPAY|PAYMENT|ONLINE|WWW\.|\.COM|\.NET|\.IO)\b/gi, ' ')
    .replace(/[#*]\w+/g, ' ')
    .replace(/\b\d{4,}\b/g, ' ')
    .replace(/[^a-zA-Z0-9\s&+.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function titleCaseMerchant(raw: string): string {
  return raw
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function parseFlexibleDate(raw: string): string | null {
  const s = raw.trim().replace(/^["']|["']$/g, '')
  // YYYY-MM-DD or YYYY/MM/DD
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  }
  // OFX YYYYMMDD
  const ofx = s.match(/^(\d{4})(\d{2})(\d{2})/)
  if (ofx) {
    return `${ofx[1]}-${ofx[2]}-${ofx[3]}`
  }
  // MM/DD/YYYY or DD/MM/YYYY
  const slash = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (slash) {
    let a = Number(slash[1])
    let b = Number(slash[2])
    let y = Number(slash[3])
    if (y < 100) y += 2000
    // If first part > 12, it's DD/MM/YYYY
    let month = a
    let day = b
    if (a > 12 && b <= 12) {
      day = a
      month = b
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }
  return null
}

function parseAmountCents(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/[$€£¥,\s]/g, '')
  if (!cleaned) return null
  const num = Number(cleaned)
  if (!Number.isFinite(num) || num === 0) return null
  return Math.round(num * 100)
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

function parseOfx(text: string): ParsedTransaction[] {
  const txns: ParsedTransaction[] = []
  const blocks = text.split(/<STMTTRN>/i).slice(1)
  for (const block of blocks) {
    const dateRaw = block.match(/<DTPOSTED>([^<\r\n]+)/i)?.[1]
    const amtRaw = block.match(/<TRNAMT>([^<\r\n]+)/i)?.[1]
    const nameRaw =
      block.match(/<NAME>([^<\r\n]+)/i)?.[1] || block.match(/<MEMO>([^<\r\n]+)/i)?.[1]
    if (!dateRaw || !amtRaw || !nameRaw) continue
    const date = parseFlexibleDate(dateRaw)
    const cents = parseAmountCents(amtRaw)
    if (!date || cents === null) continue
    // Only consider debits (negative amounts in OFX)
    if (cents >= 0) continue
    const normalized = normalizeMerchant(nameRaw)
    if (!normalized) continue
    txns.push({
      date,
      merchant: nameRaw.trim(),
      normalizedMerchant: normalized.toLowerCase(),
      amountCents: Math.abs(cents),
    })
  }
  return txns
}

function parseCsv(text: string): ParsedTransaction[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length < 2) return []

  const delimiter = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ','
  const headers = splitCsvLine(lines[0], delimiter).map((h) => h.toLowerCase())

  let dateIdx = headers.findIndex((h) => /date|posted|time/.test(h))
  let descIdx = headers.findIndex((h) => /desc|merchant|name|payee|memo|vendor/.test(h))
  let amountIdx = headers.findIndex((h) => /amount|debit|charge|total|value/.test(h))

  const hasHeader = dateIdx !== -1 || descIdx !== -1 || amountIdx !== -1
  if (dateIdx === -1) dateIdx = 0
  if (descIdx === -1) descIdx = 1
  if (amountIdx === -1) amountIdx = 2

  const startRow = hasHeader ? 1 : 0
  const rawRows: { date: string; merchant: string; cents: number }[] = []

  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter)
    const date = parseFlexibleDate(cols[dateIdx] ?? '')
    const merchant = (cols[descIdx] ?? '').replace(/^["']|["']$/g, '').trim()
    const cents = parseAmountCents(cols[amountIdx] ?? '')
    if (!date || !merchant || cents === null) continue
    rawRows.push({ date, merchant, cents })
  }

  // If the file uses negative numbers for charges (common in bank CSVs), ignore positive deposits
  const hasNegatives = rawRows.some((r) => r.cents < 0)
  const charges = hasNegatives ? rawRows.filter((r) => r.cents < 0) : rawRows

  return charges
    .map((r) => {
      const normalized = normalizeMerchant(r.merchant)
      return {
        date: r.date,
        merchant: r.merchant,
        normalizedMerchant: normalized.toLowerCase(),
        amountCents: Math.abs(r.cents),
      }
    })
    .filter((r) => r.normalizedMerchant.length >= 2)
}

export function detectRecurringFromStatement(
  content: string,
  defaultCurrency = 'USD',
): { totalRows: number; candidates: DetectedRecurringCharge[] } {
  const isOfx = /<OFX>|<STMTTRN>/i.test(content)
  const txns = isOfx ? parseOfx(content) : parseCsv(content)

  const groups = new Map<string, ParsedTransaction[]>()
  for (const t of txns) {
    const existing = groups.get(t.normalizedMerchant) ?? []
    existing.push(t)
    groups.set(t.normalizedMerchant, existing)
  }

  const today = todayIso()
  const candidates: DetectedRecurringCharge[] = []

  for (const [key, list] of groups.entries()) {
    list.sort((a, b) => a.date.localeCompare(b.date))
    const catalog = matchCatalogService(key)

    // Need at least 2 charges OR 1 charge matching a known subscription catalog entry
    if (list.length < 2 && !catalog) continue

    const intervals: number[] = []
    for (let i = 1; i < list.length; i++) {
      const gap = daysUntil(list[i].date, list[i - 1].date)
      if (gap > 0) intervals.push(gap)
    }

    let billingCycle: BillingCycle = catalog?.defaultCycle ?? 'monthly'
    let confidence: 'high' | 'medium' = 'medium'

    if (intervals.length > 0) {
      const median = [...intervals].sort((a, b) => a - b)[Math.floor(intervals.length / 2)]
      if (median >= 6 && median <= 8) {
        billingCycle = 'weekly'
        confidence = 'high'
      } else if (median >= 13 && median <= 15) {
        billingCycle = 'biweekly'
        confidence = 'high'
      } else if (median >= 26 && median <= 34) {
        billingCycle = 'monthly'
        confidence = 'high'
      } else if (median >= 85 && median <= 96) {
        billingCycle = 'quarterly'
        confidence = 'high'
      } else if (median >= 175 && median <= 190) {
        billingCycle = 'semiannual'
        confidence = 'high'
      } else if (median >= 355 && median <= 375) {
        billingCycle = 'yearly'
        confidence = 'high'
      } else if (!catalog) {
        // Irregular one-off retail purchases (groceries, cafes) — skip
        continue
      }
    }

    const latest = list[list.length - 1]
    // Check price stability for non-catalog merchants
    if (!catalog && list.length >= 2) {
      const amounts = list.map((x) => x.amountCents)
      const min = Math.min(...amounts)
      const max = Math.max(...amounts)
      if (min > 0 && max / min > 1.35) continue
    }

    let nextRenewalDate = advanceRenewalDate(latest.date, billingCycle)
    let guard = 0
    while (nextRenewalDate < today && guard < 24) {
      nextRenewalDate = advanceRenewalDate(nextRenewalDate, billingCycle)
      guard++
    }

    const displayName = catalog?.name ?? titleCaseMerchant(normalizeMerchant(latest.merchant))
    candidates.push({
      id: `imp_${key.replace(/\s+/g, '_')}`,
      merchant: latest.merchant,
      suggestedName: displayName,
      category: catalog?.category ?? 'Software',
      amountCents: latest.amountCents,
      currency: defaultCurrency,
      billingCycle,
      occurrences: list.length,
      lastChargeDate: latest.date,
      nextRenewalDate,
      confidence: catalog && list.length >= 2 ? 'high' : confidence,
      cancelUrl: catalog?.cancelUrl ?? null,
      websiteUrl: catalog?.websiteUrl ?? null,
      accentColor: catalog?.accentColor ?? null,
      iconSlug: catalog?.slug ?? null,
    })
  }

  candidates.sort((a, b) => {
    if (a.confidence !== b.confidence) return a.confidence === 'high' ? -1 : 1
    return b.amountCents - a.amountCents
  })

  return { totalRows: txns.length, candidates }
}

export const SAMPLE_STATEMENT_CSV = `Date,Description,Amount
2026-09-14,NETFLIX.COM #88412,-17.99
2026-09-18,WHOLE FOODS MARKET #104,-84.32
2026-09-21,SPOTIFY USA RECURRING,-11.99
2026-09-25,APPLE.COM/BILL ICLOUD+,-9.99
2026-10-02,HETZNER ONLINE GMBH,-5.80
2026-10-14,NETFLIX.COM #88412,-17.99
2026-10-15,BLUE BOTTLE COFFEE,-6.75
2026-10-21,SPOTIFY USA RECURRING,-11.99
2026-10-25,APPLE.COM/BILL ICLOUD+,-9.99
2026-11-02,HETZNER ONLINE GMBH,-5.80
2026-11-10,KAGI SEARCH PRO,-10.00
2026-11-14,NETFLIX.COM #88412,-17.99
2026-11-21,SPOTIFY USA RECURRING,-11.99
2026-11-25,APPLE.COM/BILL ICLOUD+,-9.99
2026-12-02,HETZNER ONLINE GMBH,-5.80
2026-12-10,KAGI SEARCH PRO,-10.00
2026-12-14,NETFLIX.COM #88412,-17.99
2026-12-18,1PASSWORD ANNUAL RENEWAL,-35.88
2026-12-21,SPOTIFY USA RECURRING,-11.99
2026-12-25,APPLE.COM/BILL ICLOUD+,-9.99`
