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
  {
    id: 'xrp-gbp',
    label: 'XRP',
    provider: 'yahoo',
    providerSymbol: 'XRP-GBP',
    currency: 'GBP',
    market: 'crypto',
    scale: 1,
    enabled: true,
  },
  {
    id: 'amzn',
    label: 'Amazon',
    provider: 'yahoo',
    providerSymbol: 'AMZN',
    currency: 'USD',
    market: 'equity',
    scale: 1,
    enabled: true,
  },
  {
    id: 'nvda',
    label: 'NVIDIA',
    provider: 'yahoo',
    providerSymbol: 'NVDA',
    currency: 'USD',
    market: 'equity',
    scale: 1,
    enabled: true,
  },
  {
    id: 'net',
    label: 'Cloudflare',
    provider: 'yahoo',
    providerSymbol: 'NET',
    currency: 'USD',
    market: 'equity',
    scale: 1,
    enabled: true,
  },
  {
    id: 'spcx',
    label: 'SpaceX',
    provider: 'yahoo',
    // Listed on Nasdaq 2026-06-12, so history starts there rather than 5y back.
    providerSymbol: 'SPCX',
    currency: 'USD',
    market: 'equity',
    scale: 1,
    enabled: true,
  },
]
