import { describe, expect, it } from 'vitest'
import { formatAxisValue, formatPercent, formatPrice, toIsoDay } from '#shared/format'

describe('formatPrice', () => {
  it('drops decimals for large values and adds them for small ones', () => {
    expect(formatPrice(56_760.28, 'GBP')).toBe('£56,760')
    expect(formatPrice(362.86, 'USD')).toBe('$362.86')
    // Sub-£1 equities (Avacta) would round to £0.68 vs £0.6800 — the extra
    // digits matter when a penny move is 1.5% of the price.
    expect(formatPrice(0.68, 'GBP')).toBe('£0.6800')
  })
})

describe('formatAxisValue', () => {
  it('uses one precision across a whole axis, chosen from the maximum', () => {
    const axisMax = 1.98
    expect(formatAxisValue(1.98, 'GBP', axisMax)).toBe('£1.98')
    // Without a shared precision this tick would render as £0.1490.
    expect(formatAxisValue(0.149, 'GBP', axisMax)).toBe('£0.15')
  })
})

describe('formatPercent', () => {
  it('always carries an explicit sign', () => {
    expect(formatPercent(5.432)).toBe('+5.43%')
    expect(formatPercent(-39.8)).toBe('-39.80%')
    expect(formatPercent(0)).toBe('+0.00%')
  })
})

describe('toIsoDay', () => {
  it('uses the UTC calendar day, not the local one', () => {
    // 23:30 UTC is already the next day in some local zones; storage must not
    // depend on where the collector happens to run.
    expect(toIsoDay(new Date('2026-08-23T23:30:00Z'))).toBe('2026-08-23')
  })
})
