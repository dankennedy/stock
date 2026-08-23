import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchFxRates } from '#providers/fx'

function chartResponse(body: unknown) {
  return { ok: true, status: 200, json: async () => body } as Response
}

function yahooFx(timestamps: number[], closes: Array<number | null>) {
  return chartResponse({
    chart: {
      error: null,
      result: [{ timestamp: timestamps, indicators: { quote: [{ close: closes }] } }],
    },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchFxRates', () => {
  it('requests the <quote>GBP=X pair so the rate needs no reciprocal', async () => {
    const stub = vi.fn(async () => yahooFx([1_755_648_000], [0.7327]))
    vi.stubGlobal('fetch', stub)

    const rates = await fetchFxRates('USD')

    expect(stub.mock.calls[0]![0]!.toString()).toContain('USDGBP%3DX')
    // 0.7327 GBP per USD — used as a direct multiplier.
    expect(rates).toEqual([{ date: '2025-08-20', rate: 0.7327 }])
  })

  it('drops null, zero and negative rates rather than zeroing out prices', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        yahooFx([1_755_648_000, 1_755_734_400, 1_755_993_600, 1_756_080_000], [0.73, null, 0, -1]),
      ),
    )

    const rates = await fetchFxRates('USD')

    expect(rates).toHaveLength(1)
    expect(rates[0]!.rate).toBeCloseTo(0.73)
  })

  it('returns rates ascending by date', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => yahooFx([1_755_993_600, 1_755_648_000], [0.74, 0.73])),
    )

    const rates = await fetchFxRates('USD')

    const dates = rates.map((r) => r.date)
    expect(dates).toEqual(dates.toSorted())
  })

  it('surfaces a provider error instead of returning no rates', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        chartResponse({ chart: { error: { description: 'No data found' }, result: null } }),
      ),
    )

    await expect(fetchFxRates('USD')).rejects.toThrow(/No data found/)
  })
})
