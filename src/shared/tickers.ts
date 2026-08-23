import type { Ticker } from './types'

/**
 * Seed ticker list. This is the source of truth for a fresh database — it is
 * loaded into the `tickers` table by src/db/seed.sql on first deploy.
 *
 * At runtime the database is authoritative, because the protected admin UI can
 * add and remove tickers without a deploy. Keep this list roughly in sync so a
 * rebuilt database starts from a sensible state.
 */
export const SEED_TICKERS: Ticker[] = [
  {
    id: 'btc-gbp',
    label: 'Bitcoin',
    // Yahoo rather than CoinGecko: CoinGecko's free tier caps history at 365
    // days, which cannot fill the 5Y chart. See docs/data-providers.md.
    provider: 'yahoo',
    providerSymbol: 'BTC-GBP',
    currency: 'GBP',
    market: 'crypto',
    scale: 1,
    enabled: true,
  },
  {
    id: 'avct-l',
    label: 'Avacta Group',
    provider: 'yahoo',
    providerSymbol: 'AVCT.L',
    // Yahoo reports LSE prices in pence; scale converts GBX -> GBP.
    currency: 'GBP',
    market: 'equity',
    scale: 0.01,
    enabled: true,
  },
  {
    id: 'tsla',
    label: 'Tesla',
    provider: 'yahoo',
    providerSymbol: 'TSLA',
    currency: 'USD',
    market: 'equity',
    scale: 1,
    enabled: true,
  },
]
