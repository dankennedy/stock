/**
 * Every figure in the UI is GBP to two decimal places — including axis ticks, so
 * a single axis can never mix precisions.
 */
const GBP = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatPrice(value: number): string {
  return GBP.format(value)
}

/**
 * Axis ticks use the same formatting as everything else. Kept as a separate
 * function so the chart's call sites stay explicit about what they are labelling.
 */
export function formatAxisValue(value: number): string {
  return GBP.format(value)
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
