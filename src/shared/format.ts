const CURRENCY_LOCALE: Record<string, string> = { GBP: 'en-GB', USD: 'en-US', EUR: 'de-DE' }

/**
 * Formats a price. Crypto and low-priced equities need more precision than the
 * usual two decimal places, so the fraction digits scale with magnitude.
 */
export function formatPrice(value: number, currency: string): string {
  const digits = Math.abs(value) >= 1000 ? 0 : Math.abs(value) >= 1 ? 2 : 4
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency] ?? 'en-GB', {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)
}

/**
 * Formats a value for an axis tick. Precision is chosen once from the axis
 * maximum and applied to every tick, so a single axis never mixes "£1.98" with
 * "£0.1490".
 */
export function formatAxisValue(value: number, currency: string, axisMax: number): string {
  const magnitude = Math.abs(axisMax)
  const digits = magnitude >= 1000 ? 0 : magnitude >= 10 ? 1 : magnitude >= 1 ? 2 : 4
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency] ?? 'en-GB', {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)
}

export function formatPercent(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`
}

export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

/** `YYYY-MM-DD` for a UTC instant. All stored dates use this shape. */
export function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}
