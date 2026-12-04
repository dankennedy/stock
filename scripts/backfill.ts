/**
 * Generates the SQL to seed 5+ years of daily history, then hands it to
 * wrangler. Deliberately standalone: it does not import from src/, so it runs
 * with plain `node` and needs neither a built Worker nor an Access token.
 *
 *   node scripts/backfill.ts --years 5 --out .data/backfill.sql
 *   node scripts/backfill.ts --tickers xrp-gbp,amzn   # only these ids
 *   pnpm wrangler d1 execute stock --remote --file=.data/backfill.sql
 *
 * Writing SQL rather than calling the deployed API keeps the initial backfill
 * (~5,500 rows) off the Worker's CPU-time budget and makes it re-runnable.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'

interface SeedTicker {
  id: string
  provider: 'yahoo'
  providerSymbol: string
  /** Source currency as stored. Non-GBP tickers need an FX series too. */
  currency: string
  scale: number
}

// Mirrors SEED_TICKERS in src/shared/tickers.ts.
const TICKERS: SeedTicker[] = [
  { id: 'btc-gbp', provider: 'yahoo', providerSymbol: 'BTC-GBP', currency: 'GBP', scale: 1 },
  { id: 'avct-l', provider: 'yahoo', providerSymbol: 'AVCT.L', currency: 'GBP', scale: 0.01 },
  { id: 'tsla', provider: 'yahoo', providerSymbol: 'TSLA', currency: 'USD', scale: 1 },
  { id: 'xrp-gbp', provider: 'yahoo', providerSymbol: 'XRP-GBP', currency: 'GBP', scale: 1 },
  { id: 'amzn', provider: 'yahoo', providerSymbol: 'AMZN', currency: 'USD', scale: 1 },
  { id: 'nvda', provider: 'yahoo', providerSymbol: 'NVDA', currency: 'USD', scale: 1 },
  { id: 'net', provider: 'yahoo', providerSymbol: 'NET', currency: 'USD', scale: 1 },
  { id: 'spcx', provider: 'yahoo', providerSymbol: 'SPCX', currency: 'USD', scale: 1 },
  { id: 'ant', provider: 'yahoo', providerSymbol: 'ANT', currency: 'USD', scale: 1 },
]

const DISPLAY_CURRENCY = 'GBP'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36'

const { values } = parseArgs({
  options: {
    years: { type: 'string', default: '5' },
    out: { type: 'string', default: '.data/backfill.sql' },
    /** Comma-separated ticker ids; omit for all. Unknown ids are skipped. */
    tickers: { type: 'string' },
  },
})

const years = Number(values.years)
const outPath = String(values.out)

if (!Number.isInteger(years) || years < 1 || years > 20) {
  console.error('--years must be an integer between 1 and 20')
  process.exit(1)
}

const requested = values.tickers
  ?.split(',')
  .map((id) => id.trim())
  .filter(Boolean)

// An id in D1 but not in TICKERS (e.g. added by hand) cannot be backfilled from
// here; warn rather than fail so the deploy that calls this still succeeds.
for (const id of requested ?? []) {
  if (!TICKERS.some((t) => t.id === id)) console.warn(`${id}: not in TICKERS, skipped`)
}

const selected = requested ? TICKERS.filter((t) => requested.includes(t.id)) : TICKERS

if (selected.length === 0) {
  console.info('Nothing to backfill; no file written.')
  process.exit(0)
}

interface Bar {
  date: string
  open: number | null
  high: number | null
  low: number | null
  close: number
  volume: number | null
}

/** Fetches daily closes for any Yahoo symbol, price or FX pair. */
async function fetchCloses(symbol: string): Promise<Array<{ date: string; close: number }>> {
  const url = new URL(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`,
  )
  url.searchParams.set('interval', '1d')
  url.searchParams.set('range', `${years}y`)

  const response = await fetch(url, { headers: { 'user-agent': USER_AGENT } })
  if (!response.ok) throw new Error(`${symbol}: HTTP ${response.status}`)

  const payload = (await response.json()) as {
    chart: {
      error: { description: string } | null
      result: Array<{
        timestamp?: number[]
        indicators: { quote?: Array<{ close?: Array<number | null> }> }
      }> | null
    }
  }

  if (payload.chart.error) throw new Error(`${symbol}: ${payload.chart.error.description}`)
  const result = payload.chart.result?.[0]
  if (!result) throw new Error(`${symbol}: empty result`)

  const timestamps = result.timestamp ?? []
  const closes = result.indicators.quote?.[0]?.close ?? []
  const byDate = new Map<string, { date: string; close: number }>()

  for (const [index, seconds] of timestamps.entries()) {
    const close = closes[index]
    if (close === null || close === undefined || !Number.isFinite(close) || close <= 0) continue
    const date = new Date(seconds * 1000).toISOString().slice(0, 10)
    byDate.set(date, { date, close })
  }

  return [...byDate.values()].toSorted((a, b) => a.date.localeCompare(b.date))
}

async function fetchBars(ticker: SeedTicker): Promise<Bar[]> {
  const url = new URL(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker.providerSymbol)}`,
  )
  url.searchParams.set('interval', '1d')
  url.searchParams.set('range', `${years}y`)

  const response = await fetch(url, { headers: { 'user-agent': USER_AGENT } })
  if (!response.ok) throw new Error(`${ticker.providerSymbol}: HTTP ${response.status}`)

  const payload = (await response.json()) as {
    chart: {
      error: { description: string } | null
      result: Array<{
        timestamp?: number[]
        indicators: {
          quote?: Array<Record<'open' | 'high' | 'low' | 'close' | 'volume', Array<number | null>>>
        }
      }> | null
    }
  }

  if (payload.chart.error)
    throw new Error(`${ticker.providerSymbol}: ${payload.chart.error.description}`)

  const result = payload.chart.result?.[0]
  if (!result) throw new Error(`${ticker.providerSymbol}: empty result`)

  const timestamps = result.timestamp ?? []
  const quote = result.indicators.quote?.[0]
  const byDate = new Map<string, Bar>()

  for (const [index, seconds] of timestamps.entries()) {
    const close = quote?.close?.[index]
    if (close === null || close === undefined || !Number.isFinite(close)) continue

    const date = new Date(seconds * 1000).toISOString().slice(0, 10)
    byDate.set(date, {
      date,
      open: scale(quote?.open?.[index], ticker.scale),
      high: scale(quote?.high?.[index], ticker.scale),
      low: scale(quote?.low?.[index], ticker.scale),
      close: close * ticker.scale,
      volume: Number.isFinite(quote?.volume?.[index]) ? (quote?.volume?.[index] ?? null) : null,
    })
  }

  return [...byDate.values()].toSorted((a, b) => a.date.localeCompare(b.date))
}

function scale(value: number | null | undefined, factor: number): number | null {
  return value === null || value === undefined || !Number.isFinite(value) ? null : value * factor
}

function sqlValue(value: number | null): string {
  return value === null ? 'NULL' : String(value)
}

const lines: string[] = [
  `-- Generated by scripts/backfill.ts — ${years}y of daily bars.`,
  '-- Idempotent: re-running updates existing rows rather than duplicating them.',
  '',
]

let total = 0

for (const ticker of selected) {
  const bars = await fetchBars(ticker)
  console.info(
    `${ticker.providerSymbol}: ${bars.length} bars (${bars[0]?.date} .. ${bars.at(-1)?.date})`,
  )
  total += bars.length

  // One multi-row INSERT per 500 bars: small enough for wrangler to parse
  // comfortably, large enough to avoid thousands of statements.
  const CHUNK = 500
  for (let index = 0; index < bars.length; index += CHUNK) {
    const rows = bars
      .slice(index, index + CHUNK)
      .map(
        (bar) =>
          `('${ticker.id}','${bar.date}',${sqlValue(bar.open)},${sqlValue(bar.high)},${sqlValue(
            bar.low,
          )},${bar.close},${sqlValue(bar.volume)})`,
      )
    lines.push(
      'INSERT INTO prices (ticker_id, date, open, high, low, close, volume) VALUES',
      `${rows.join(',\n')}`,
      `ON CONFLICT (ticker_id, date) DO UPDATE SET
  open = excluded.open, high = excluded.high, low = excluded.low,
  close = excluded.close, volume = excluded.volume;`,
      '',
    )
  }
}

// FX series for every non-GBP source currency, so the read-time conversion has
// a rate for each bar's own date.
const quotes = [...new Set(selected.map((t) => t.currency).filter((c) => c !== DISPLAY_CURRENCY))]

for (const quote of quotes) {
  const symbol = `${quote}${DISPLAY_CURRENCY}=X`
  const rates = await fetchCloses(symbol)
  console.info(`${symbol}: ${rates.length} rates (${rates[0]?.date} .. ${rates.at(-1)?.date})`)
  total += rates.length

  const CHUNK = 500
  for (let index = 0; index < rates.length; index += CHUNK) {
    const rows = rates.slice(index, index + CHUNK).map((r) => `('${quote}','${r.date}',${r.close})`)
    lines.push(
      'INSERT INTO fx_rates (quote, date, rate) VALUES',
      `${rows.join(',\n')}`,
      'ON CONFLICT (quote, date) DO UPDATE SET rate = excluded.rate;',
      '',
    )
  }
}

await mkdir(dirname(outPath), { recursive: true })
await writeFile(outPath, lines.join('\n'), 'utf8')

console.info(`\nWrote ${total} rows to ${outPath}`)
console.info(`Apply with: pnpm wrangler d1 execute stock --remote --file=${outPath}`)
