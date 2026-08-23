import type { PriceBar, Ticker } from '#shared/types'
import { toIsoDay } from '#shared/format'
import { fetchJson } from './http'
import { ProviderError, type FetchOptions, type PriceProvider } from './types'

const BASE = 'https://query1.finance.yahoo.com/v8/finance/chart'

interface YahooChartResponse {
  chart: {
    error: { code: string; description: string } | null
    result: Array<{
      meta: { currency?: string; symbol: string }
      timestamp?: number[]
      indicators: {
        quote?: Array<{
          open?: Array<number | null>
          high?: Array<number | null>
          low?: Array<number | null>
          close?: Array<number | null>
          volume?: Array<number | null>
        }>
        adjclose?: Array<{ adjclose?: Array<number | null> }>
      }
    }> | null
  }
}

/**
 * Yahoo Finance chart endpoint. Undocumented and unsupported, but it is the only
 * no-key source that covers LSE equities, US equities and crypto pairs with
 * multi-year daily history. See docs/data-providers.md for the trade-off and the
 * migration path if it ever stops working.
 */
export const yahooProvider: PriceProvider = {
  id: 'yahoo',

  async fetchDailyBars(ticker: Ticker, options: FetchOptions = {}): Promise<PriceBar[]> {
    const url = new URL(`${BASE}/${encodeURIComponent(ticker.providerSymbol)}`)
    url.searchParams.set('interval', '1d')
    url.searchParams.set('events', 'div,split')

    if (options.from) {
      // period1/period2 are inclusive UNIX seconds. Pad the end by a day so the
      // most recent bar is never cut off by timezone rounding.
      url.searchParams.set(
        'period1',
        String(Math.floor(Date.parse(`${options.from}T00:00:00Z`) / 1000)),
      )
      const to = options.to ? `${options.to}T00:00:00Z` : new Date().toISOString()
      url.searchParams.set('period2', String(Math.floor(Date.parse(to) / 1000) + 86_400))
    } else {
      url.searchParams.set('range', '10y')
    }

    const payload = await fetchJson<YahooChartResponse>(
      url.toString(),
      'yahoo',
      ticker.providerSymbol,
    )

    if (payload.chart.error) {
      throw new ProviderError('yahoo', ticker.providerSymbol, payload.chart.error.description)
    }

    const result = payload.chart.result?.[0]
    if (!result) {
      throw new ProviderError('yahoo', ticker.providerSymbol, 'no result in response')
    }

    const timestamps = result.timestamp ?? []
    const quote = result.indicators.quote?.[0] ?? {}
    const bars: PriceBar[] = []

    for (const [index, seconds] of timestamps.entries()) {
      const close = quote.close?.[index]
      // Yahoo pads holidays and halted sessions with nulls; a bar without a
      // close carries no information, so it is dropped rather than interpolated.
      if (close === null || close === undefined || !Number.isFinite(close)) continue

      bars.push({
        date: toIsoDay(new Date(seconds * 1000)),
        open: scale(quote.open?.[index], ticker.scale),
        high: scale(quote.high?.[index], ticker.scale),
        low: scale(quote.low?.[index], ticker.scale),
        close: close * ticker.scale,
        // Volume is a count, not a price, so `scale` must not be applied.
        volume: Number.isFinite(quote.volume?.[index]) ? (quote.volume?.[index] ?? null) : null,
      })
    }

    return dedupeByDate(bars)
  },
}

function scale(value: number | null | undefined, factor: number): number | null {
  return value === null || value === undefined || !Number.isFinite(value) ? null : value * factor
}

/**
 * Intraday requests can return two bars for the same calendar day (the settled
 * bar plus a live one). The later entry wins, matching the primary-key upsert.
 */
function dedupeByDate(bars: PriceBar[]): PriceBar[] {
  const byDate = new Map<string, PriceBar>()
  for (const bar of bars) byDate.set(bar.date, bar)
  return [...byDate.values()].toSorted((a, b) => a.date.localeCompare(b.date))
}
