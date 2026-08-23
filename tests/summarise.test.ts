import { describe, expect, it } from 'vitest'
import type { PriceBar } from '#shared/types'
import { summarise } from '../src/server/utils/queries'

function bar(date: string, close: number): PriceBar {
  return { date, open: null, high: null, low: null, close, volume: null }
}

describe('summarise', () => {
  it('measures change from the first bar inside the window', () => {
    const result = summarise([
      bar('2026-08-01', 100),
      bar('2026-08-02', 90),
      bar('2026-08-03', 110),
    ])

    expect(result).not.toBeNull()
    expect(result!.first).toBe(100)
    expect(result!.last).toBe(110)
    expect(result!.changeAbsolute).toBe(10)
    expect(result!.changePercent).toBeCloseTo(10)
    // Low/high span the window, not just the endpoints.
    expect(result!.low).toBe(90)
    expect(result!.high).toBe(110)
  })

  it('returns null rather than NaN for an empty range', () => {
    expect(summarise([])).toBeNull()
  })

  it('reports a flat series as zero change', () => {
    const result = summarise([bar('2026-08-01', 50), bar('2026-08-02', 50)])
    expect(result!.changePercent).toBe(0)
  })

  it('does not divide by zero when the window opens at zero', () => {
    const result = summarise([bar('2026-08-01', 0), bar('2026-08-02', 5)])
    expect(result!.changePercent).toBe(0)
    expect(Number.isFinite(result!.changePercent)).toBe(true)
  })
})
