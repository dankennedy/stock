/** Where a ticker's data comes from. One adapter per provider. */
export type ProviderId = 'yahoo' | 'coingecko'

export type Market = 'equity' | 'crypto'

/** The timeframes the UI offers. Maps to a lookback window in days. */
export type Range = '1w' | '1m' | '1y' | '5y' | 'max'

export const RANGES: readonly Range[] = ['1w', '1m', '1y', '5y', 'max'] as const

export const RANGE_DAYS: Record<Range, number | null> = {
  '1w': 7,
  '1m': 31,
  '1y': 366,
  '5y': 1827,
  max: null,
}

export const RANGE_LABELS: Record<Range, string> = {
  '1w': '1W',
  '1m': '1M',
  '1y': '1Y',
  '5y': '5Y',
  max: 'Max',
}

/**
 * Everything is displayed in GBP. Non-GBP tickers keep their source currency in
 * the database and are converted on read, using the FX rate for each bar's own
 * date (see fx_rates and getBars).
 */
export const DISPLAY_CURRENCY = 'GBP'

export interface Ticker {
  /** Stable slug used as the primary key and in URLs, e.g. `btc-gbp`. */
  id: string
  label: string
  provider: ProviderId
  /** The symbol as the provider expects it, e.g. `AVCT.L` or `bitcoin`. */
  providerSymbol: string
  /**
   * ISO currency of the values as *stored*, after `scale` is applied. This is
   * the source currency (USD for TSLA), not the display currency — the API
   * converts to GBP on the way out.
   */
  currency: string
  market: Market
  /**
   * Multiplier applied to raw provider values before storage. LSE equities are
   * quoted in pence (GBX), so AVCT.L uses 0.01 to normalise to GBP.
   */
  scale: number
  enabled: boolean
}

/**
 * One daily bar, with prices already converted to GBP using that date's FX
 * rate. `date` is a UTC calendar day, `YYYY-MM-DD`.
 */
export interface PriceBar {
  date: string
  open: number | null
  high: number | null
  low: number | null
  close: number
  volume: number | null
}

export interface TickerSeries {
  ticker: Ticker
  /** Always 'GBP'. Present so the client never has to assume. */
  displayCurrency: string
  bars: PriceBar[]
  /** Derived summary for the requested range. Null when there is no data. */
  summary: {
    first: number
    last: number
    changeAbsolute: number
    changePercent: number
    low: number
    high: number
  } | null
}
