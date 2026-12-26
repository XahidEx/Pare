import type { BillingCycle, SubscriptionStatus } from '@/db/schema'
import { matchCatalogService } from './catalog'
import { addDaysIso, toIsoDate, todayIso } from './ledger'

export interface ParsedQuickAdd {
  name: string
  amountCents: number
  currency: string
  billingCycle: BillingCycle
  splitCount: number
  status: SubscriptionStatus
  nextRenewalDate: string
  trialEndsDate: string | null
  category: string
  cancelUrl: string | null
  websiteUrl: string | null
  accentColor: string | null
  iconSlug: string | null
  valid: boolean
}

const SYMBOL_TO_CURRENCY: Record<string, string> = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
  '₹': 'INR',
}

export function parseQuickAdd(rawInput: string, defaultCurrency = 'USD'): ParsedQuickAdd {
  let text = rawInput.trim()
  const today = todayIso()

  let currency = defaultCurrency
  let amountCents = 0
  let billingCycle: BillingCycle = 'monthly'
  let splitCount = 1
  let status: SubscriptionStatus = 'active'
  let nextRenewalDate = addDaysIso(today, 14)
  let trialEndsDate: string | null = null

  // 1. Detect trial: "trial 14d" or "14d trial" or "trial"
  const trialMatch = text.match(/\btrial(?:\s+(\d+)\s*d(?:ays?)?)?\b/i)
  if (trialMatch) {
    status = 'trial'
    const days = trialMatch[1] ? Math.max(1, Number(trialMatch[1])) : 14
    trialEndsDate = addDaysIso(today, days)
    nextRenewalDate = trialEndsDate
    text = text.replace(trialMatch[0], ' ')
  }

  // 2. Detect split: "split 2" or "/2 people" or "split 4 ways"
  const splitMatch = text.match(/\bsplit\s+(\d+)(?:\s*ways?)?\b/i)
  if (splitMatch) {
    splitCount = Math.max(1, Math.min(20, Number(splitMatch[1])))
    text = text.replace(splitMatch[0], ' ')
  }

  // 3. Detect day of month: "on the 14th" or "on 5th" or "due 20"
  const dayMatch = text.match(/\b(?:on(?:\s+the)?|due)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i)
  if (dayMatch) {
    const dayNum = Math.max(1, Math.min(31, Number(dayMatch[1])))
    const now = new Date()
    let target = new Date(now.getFullYear(), now.getMonth(), dayNum, 12, 0, 0)
    if (target.getTime() < now.getTime() - 86_400_000) {
      target = new Date(now.getFullYear(), now.getMonth() + 1, dayNum, 12, 0, 0)
    }
    nextRenewalDate = toIsoDate(target)
    text = text.replace(dayMatch[0], ' ')
  }

  // 4. Detect currency + amount + optional "/cycle"
  const priceRegex =
    /([$€£¥₹])?\s*(\d+(?:[.,]\d{1,2})?)\s*(USD|EUR|GBP|CAD|AUD|CHF|JPY|INR|SEK|NOK|PLN)?\s*(?:\/\s*(wk|week|2wk|mo|m|month|qtr|quarter|6mo|yr|y|year))?\b/i
  const priceMatch = text.match(priceRegex)
  if (priceMatch) {
    const sym = priceMatch[1]
    const rawNum = priceMatch[2].replace(',', '.')
    const code = priceMatch[3]?.toUpperCase()
    const unit = priceMatch[4]?.toLowerCase()

    amountCents = Math.round(Number(rawNum) * 100)
    if (code) currency = code
    else if (sym && SYMBOL_TO_CURRENCY[sym]) currency = SYMBOL_TO_CURRENCY[sym]

    if (unit) {
      if (unit === 'wk' || unit === 'week') billingCycle = 'weekly'
      else if (unit === '2wk') billingCycle = 'biweekly'
      else if (unit === 'mo' || unit === 'm' || unit === 'month') billingCycle = 'monthly'
      else if (unit === 'qtr' || unit === 'quarter') billingCycle = 'quarterly'
      else if (unit === '6mo') billingCycle = 'semiannual'
      else if (unit === 'yr' || unit === 'y' || unit === 'year') billingCycle = 'yearly'
    }

    text = text.replace(priceMatch[0], ' ')
  }

  // 5. Detect standalone billing cycle words
  const cycleWordMatch = text.match(
    /\b(weekly|biweekly|monthly|quarterly|semiannually|semiannual|yearly|annually|annual)\b/i,
  )
  if (cycleWordMatch) {
    const w = cycleWordMatch[1].toLowerCase()
    if (w === 'weekly') billingCycle = 'weekly'
    else if (w === 'biweekly') billingCycle = 'biweekly'
    else if (w === 'monthly') billingCycle = 'monthly'
    else if (w === 'quarterly') billingCycle = 'quarterly'
    else if (w.startsWith('semiannual')) billingCycle = 'semiannual'
    else if (w === 'yearly' || w.startsWith('annual')) billingCycle = 'yearly'
    text = text.replace(cycleWordMatch[0], ' ')
  }

  const cleanedName = text.replace(/\s+/g, ' ').trim()
  const catalogMatch = matchCatalogService(cleanedName)

  if (catalogMatch && amountCents === 0) {
    amountCents = catalogMatch.defaultAmountCents
    currency = catalogMatch.defaultCurrency
    billingCycle = catalogMatch.defaultCycle
  }

  return {
    name: cleanedName || catalogMatch?.name || '',
    amountCents,
    currency,
    billingCycle,
    splitCount,
    status,
    nextRenewalDate,
    trialEndsDate,
    category: catalogMatch?.category ?? 'Software',
    cancelUrl: catalogMatch?.cancelUrl ?? null,
    websiteUrl: catalogMatch?.websiteUrl ?? null,
    accentColor: catalogMatch?.accentColor ?? null,
    iconSlug: catalogMatch?.slug ?? null,
    valid: Boolean((cleanedName || catalogMatch) && amountCents > 0),
  }
}
