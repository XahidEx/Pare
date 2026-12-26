export interface CurrencyInfo {
  code: string
  symbol: string
  name: string
  decimals: number
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2 },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  { code: 'CHF', symbol: 'CHF ', name: 'Swiss Franc', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  { code: 'SEK', symbol: 'kr ', name: 'Swedish Krona', decimals: 2 },
  { code: 'NOK', symbol: 'kr ', name: 'Norwegian Krone', decimals: 2 },
  { code: 'DKK', symbol: 'kr ', name: 'Danish Krone', decimals: 2 },
  { code: 'PLN', symbol: 'zł', name: 'Polish Zloty', decimals: 2 },
  { code: 'CZK', symbol: 'Kč ', name: 'Czech Koruna', decimals: 2 },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', decimals: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2 },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', decimals: 2 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', decimals: 2 },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', decimals: 2 },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', decimals: 0 },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', decimals: 2 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', decimals: 2 },
  { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', decimals: 2 },
  { code: 'SAR', symbol: 'SAR ', name: 'Saudi Riyal', decimals: 2 },
  { code: 'ILS', symbol: '₪', name: 'Israeli Shekel', decimals: 2 },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', decimals: 2 },
  { code: 'TWD', symbol: 'NT$', name: 'New Taiwan Dollar', decimals: 0 },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', decimals: 2 },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', decimals: 0 },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', decimals: 2 },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', decimals: 2 },
  { code: 'HUF', symbol: 'Ft ', name: 'Hungarian Forint', decimals: 0 },
  { code: 'RON', symbol: 'lei ', name: 'Romanian Leu', decimals: 2 },
  { code: 'BGN', symbol: 'лв ', name: 'Bulgarian Lev', decimals: 2 },
  { code: 'ISK', symbol: 'kr ', name: 'Icelandic Króna', decimals: 0 },
  { code: 'UAH', symbol: '₴', name: 'Ukrainian Hryvnia', decimals: 2 },
  { code: 'CLP', symbol: 'CL$', name: 'Chilean Peso', decimals: 0 },
  { code: 'COP', symbol: 'CO$', name: 'Colombian Peso', decimals: 0 },
  { code: 'ARS', symbol: 'AR$', name: 'Argentine Peso', decimals: 2 },
]

export const CURRENCY_MAP = new Map(CURRENCIES.map((c) => [c.code, c]))

// Baseline USD-relative rates so offline installs convert immediately before the first ECB sync
export const BASELINE_FX_RATES_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  CAD: 1.38,
  AUD: 1.53,
  CHF: 0.88,
  JPY: 152,
  SEK: 10.6,
  NOK: 10.9,
  DKK: 6.86,
  PLN: 3.98,
  CZK: 23.2,
  NZD: 1.67,
  SGD: 1.34,
  HKD: 7.79,
  INR: 84.1,
  BRL: 5.72,
  MXN: 19.8,
  KRW: 1380,
  TRY: 34.4,
  ZAR: 17.8,
  AED: 3.67,
  SAR: 3.75,
  ILS: 3.71,
  CNY: 7.18,
  TWD: 32.1,
  THB: 33.8,
  IDR: 15700,
  MYR: 4.38,
  PHP: 58.2,
  HUF: 372,
  RON: 4.58,
  BGN: 1.8,
  ISK: 138,
  UAH: 41.3,
  CLP: 950,
  COP: 4250,
  ARS: 995,
}

export function convertCents(
  amountCents: number,
  fromCurrency: string,
  toCurrency: string,
  ratesUsd: Record<string, number>,
): number {
  if (fromCurrency === toCurrency) return amountCents
  const fromRate = ratesUsd[fromCurrency] ?? BASELINE_FX_RATES_USD[fromCurrency] ?? 1
  const toRate = ratesUsd[toCurrency] ?? BASELINE_FX_RATES_USD[toCurrency] ?? 1
  return Math.round((amountCents / fromRate) * toRate)
}

export function formatMoney(amountCents: number, currency: string, compact = false): string {
  const info = CURRENCY_MAP.get(currency)
  const decimals = info?.decimals ?? 2
  const amount = amountCents / 100

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: compact && Number.isInteger(amount) ? 0 : decimals,
      maximumFractionDigits: decimals,
    }).format(amount)
  } catch {
    const sym = info?.symbol ?? `${currency} `
    return `${sym}${amount.toFixed(decimals)}`
  }
}
