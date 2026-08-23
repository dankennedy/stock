import { describe, expect, it } from 'vitest'
import { formatAxisValue, formatPercent, formatPrice, toIsoDay } from '#shared/format'

describe('formatPrice', () => {
  it('always renders GBP to exactly two decimal places', () => {
    expect(formatPrice(56_760.28)).toBe('£56,760.28')
    expect(formatPrice(362.86)).toBe('£362.86')
    expect(formatPrice(0.68)).toBe('£0.68')
    // Sub-penny values round rather than gaining extra digits.
    expect(formatPrice(0.6849)).toBe('£0.68')
    expect(formatPrice(0)).toBe('£0.00')
  })

  it('renders negatives without losing the currency symbol', () => {
    expect(formatPrice(-12.5)).toBe('-£12.50')
  })
})

describe('formatAxisValue', () => {
  it('matches formatPrice, so an axis never mixes precisions', () => {
    for (const value of [1.98, 0.149, 92_515.35, 0]) {
      expect(formatAxisValue(value)).toBe(formatPrice(value))
    }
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
