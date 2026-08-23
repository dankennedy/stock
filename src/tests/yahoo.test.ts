import { describe, expect, it, vi, afterEach } from 'vitest'
import type { Ticker } from '#shared/types'
import { yahooProvider } from '#providers/yahoo'

const avacta: Ticker = {
  id: 'avct-l',
  label: 'Avacta Group',
  provider: 'yahoo',
  providerSymbol: 'AVCT.L',
  currency: 'GBP',
  market: 'equity',
  // LSE quotes pence; the adapter must normalise to pounds.
  scale: 0.01,
  enabled: true,
}

/** Shape trimmed from a real query1.finance.yahoo.com/v8/finance/chart response. */
function chartResponse(body: unknown) {
  return { ok: true, status: 200, json: async () => body } as Response
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('yahooProvider', () => {
  it('applies scale to prices but not to volume, and skips null closes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        chartResponse({
          chart: {
            error: null,
            result: [
              {
                meta: { currency: 'GBp', symbol: 'AVCT.L' },
                // 2025-08-20, 2025-08-21, 2025-08-24
                timestamp: [1_755_648_000, 1_755_734_400, 1_755_993_600],
                indicators: {
                  quote: [
                    {
                      open: [70, 68, null],
                      high: [72, 69, null],
                      low: [66, 67, null],
                      // The third session is a holiday pad — no close, so no bar.
                      close: [68, 68.5, null],
                      volume: [1_500_000, 900_000, null],
                    },
                  ],
                },
              },
            ],
          },
        }),
      ),
    )

    const bars = await yahooProvider.fetchDailyBars(avacta)

    expect(bars).toHaveLength(2)
    // 68 pence becomes £0.68.
    expect(bars[0]!.close).toBeCloseTo(0.68)
    expect(bars[0]!.open).toBeCloseTo(0.7)
    expect(bars[1]!.close).toBeCloseTo(0.685)
    // Volume is a share count; scaling it would be wrong.
    expect(bars[0]!.volume).toBe(1_500_000)
  })

  it('keeps the last bar when a day appears twice', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        chartResponse({
          chart: {
            error: null,
            result: [
              {
                meta: { currency: 'GBp', symbol: 'AVCT.L' },
                // Same calendar day twice: a settled bar plus a live one.
                timestamp: [1_755_648_000, 1_755_650_000],
                indicators: {
                  quote: [{ open: [], high: [], low: [], close: [68, 69], volume: [] }],
                },
              },
            ],
          },
        }),
      ),
    )

    const bars = await yahooProvider.fetchDailyBars(avacta)

    expect(bars).toHaveLength(1)
    expect(bars[0]!.close).toBeCloseTo(0.69)
  })

  it('surfaces a provider-side error instead of returning empty data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        chartResponse({
          chart: {
            error: { code: 'Not Found', description: 'No data found, symbol may be delisted' },
            result: null,
          },
        }),
      ),
    )

    await expect(yahooProvider.fetchDailyBars(avacta)).rejects.toThrow(/may be delisted/)
  })

  it('does not retry a non-retryable 404', async () => {
    const stub = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response)
    vi.stubGlobal('fetch', stub)

    await expect(yahooProvider.fetchDailyBars(avacta)).rejects.toThrow(/not retryable/)
    expect(stub).toHaveBeenCalledTimes(1)
  })
})
