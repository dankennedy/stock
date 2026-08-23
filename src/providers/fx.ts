import { toIsoDay } from '#shared/format'
import { fetchJson } from './http'
import { ProviderError, type FetchOptions } from './types'

const BASE = 'https://query1.finance.yahoo.com/v8/finance/chart'

/** One day's conversion rate: GBP per 1 unit of the quote currency. */
export interface FxRate {
  date: string
  rate: number
}

interface YahooChartResponse {
  chart: {
    error: { description: string } | null
    result: Array<{
      timestamp?: number[]
      indicators: { quote?: Array<{ close?: Array<number | null> }> }
    }> | null
  }
}

/**
 * Daily rates for converting `quote` into GBP.
 *
 * Yahoo exposes FX pairs as `<from><to>=X`, so `USDGBP=X` returns GBP per USD
 * directly — no reciprocal arithmetic, which keeps rounding out of the picture.
 */
export async function fetchFxRates(quote: string, options: FetchOptions = {}): Promise<FxRate[]> {
  const symbol = `${quote.toUpperCase()}GBP=X`

  const url = new URL(`${BASE}/${encodeURIComponent(symbol)}`)
  url.searchParams.set('interval', '1d')

  if (options.from) {
    url.searchParams.set(
      'period1',
      String(Math.floor(Date.parse(`${options.from}T00:00:00Z`) / 1000)),
    )
    const to = options.to ? `${options.to}T00:00:00Z` : new Date().toISOString()
    url.searchParams.set('period2', String(Math.floor(Date.parse(to) / 1000) + 86_400))
  } else {
    url.searchParams.set('range', '10y')
  }

  const payload = await fetchJson<YahooChartResponse>(url.toString(), 'yahoo-fx', symbol)

  if (payload.chart.error) {
    throw new ProviderError('yahoo-fx', symbol, payload.chart.error.description)
  }

  const result = payload.chart.result?.[0]
  if (!result) throw new ProviderError('yahoo-fx', symbol, 'no result in response')

  const timestamps = result.timestamp ?? []
  const closes = result.indicators.quote?.[0]?.close ?? []
  const byDate = new Map<string, FxRate>()

  for (const [index, seconds] of timestamps.entries()) {
    const rate = closes[index]
    // A zero or missing rate would silently zero out every converted price.
    if (rate === null || rate === undefined || !Number.isFinite(rate) || rate <= 0) continue
    byDate.set(toIsoDay(new Date(seconds * 1000)), {
      date: toIsoDay(new Date(seconds * 1000)),
      rate,
    })
  }

  return [...byDate.values()].toSorted((a, b) => a.date.localeCompare(b.date))
}
