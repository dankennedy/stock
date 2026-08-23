import type { PriceBar, Ticker } from '#shared/types'

export interface FetchOptions {
  /** Inclusive start of the window, `YYYY-MM-DD`. Omit for the provider max. */
  from?: string
  /** Inclusive end of the window, `YYYY-MM-DD`. Defaults to today. */
  to?: string
}

/**
 * A market-data adapter. Every provider is reduced to the same shape so the
 * collector, the backfill script and the API never depend on a specific vendor.
 * Swapping providers should mean writing one new file and changing a ticker row.
 */
export interface PriceProvider {
  readonly id: string
  /** Daily bars, ascending by date, with `scale` already applied. */
  fetchDailyBars(ticker: Ticker, options?: FetchOptions): Promise<PriceBar[]>
}

export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    readonly symbol: string,
    message: string,
    override readonly cause?: unknown,
  ) {
    super(`[${provider}:${symbol}] ${message}`)
    this.name = 'ProviderError'
  }
}
