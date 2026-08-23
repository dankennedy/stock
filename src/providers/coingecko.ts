import type { PriceBar, Ticker } from '#shared/types'
import { toIsoDay } from '#shared/format'
import { fetchJson } from './http'
import { ProviderError, type FetchOptions, type PriceProvider } from './types'

const BASE = 'https://api.coingecko.com/api/v3'

/** CoinGecko's free tier refuses history older than this. */
const FREE_TIER_MAX_DAYS = 365

interface MarketChartResponse {
  prices?: Array<[number, number]>
  total_volumes?: Array<[number, number]>
}

/**
 * CoinGecko fallback, for coins Yahoo does not list. Not used by the seed
 * tickers: the free tier caps history at 365 days, so it cannot fill a 5Y chart.
 * Kept because it is an official, documented API — if Yahoo breaks, this is the
 * migration target for crypto (see docs/data-providers.md).
 */
export const coingeckoProvider: PriceProvider = {
  id: 'coingecko',

  async fetchDailyBars(ticker: Ticker, options: FetchOptions = {}): Promise<PriceBar[]> {
    const requestedDays = options.from
      ? Math.ceil((Date.now() - Date.parse(`${options.from}T00:00:00Z`)) / 86_400_000)
      : FREE_TIER_MAX_DAYS

    const days = Math.min(Math.max(requestedDays, 1), FREE_TIER_MAX_DAYS)

    const url = new URL(`${BASE}/coins/${encodeURIComponent(ticker.providerSymbol)}/market_chart`)
    url.searchParams.set('vs_currency', ticker.currency.toLowerCase())
    url.searchParams.set('days', String(days))
    url.searchParams.set('interval', 'daily')

    const payload = await fetchJson<MarketChartResponse>(
      url.toString(),
      'coingecko',
      ticker.providerSymbol,
    )

    if (!payload.prices?.length) {
      throw new ProviderError('coingecko', ticker.providerSymbol, 'no prices in response')
    }

    const volumeByDay = new Map<string, number>()
    for (const [ms, volume] of payload.total_volumes ?? []) {
      volumeByDay.set(toIsoDay(new Date(ms)), volume)
    }

    const byDate = new Map<string, PriceBar>()
    for (const [ms, price] of payload.prices) {
      if (!Number.isFinite(price)) continue
      const date = toIsoDay(new Date(ms))
      // market_chart returns a single price per day, not a full OHLC bar, so
      // open/high/low stay null rather than being faked from the close.
      byDate.set(date, {
        date,
        open: null,
        high: null,
        low: null,
        close: price * ticker.scale,
        volume: volumeByDay.get(date) ?? null,
      })
    }

    return [...byDate.values()].toSorted((a, b) => a.date.localeCompare(b.date))
  },
}
