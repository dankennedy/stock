import type { PriceBar, Range, Ticker, TickerSeries } from '#shared/types'
import { RANGE_DAYS } from '#shared/types'

/** Row shape as stored in D1 — snake_case, integers for booleans. */
interface TickerRow {
  id: string
  label: string
  provider: string
  provider_symbol: string
  currency: string
  market: string
  scale: number
  enabled: number
}

function toTicker(row: TickerRow): Ticker {
  return {
    id: row.id,
    label: row.label,
    provider: row.provider as Ticker['provider'],
    providerSymbol: row.provider_symbol,
    currency: row.currency,
    market: row.market as Ticker['market'],
    scale: row.scale,
    enabled: row.enabled === 1,
  }
}

export async function listTickers(db: D1Database, includeDisabled = false): Promise<Ticker[]> {
  const sql = includeDisabled
    ? 'SELECT * FROM tickers ORDER BY label'
    : 'SELECT * FROM tickers WHERE enabled = 1 ORDER BY label'
  const { results } = await db.prepare(sql).all<TickerRow>()
  return results.map(toTicker)
}

export async function getTicker(db: D1Database, id: string): Promise<Ticker | null> {
  const row = await db.prepare('SELECT * FROM tickers WHERE id = ?').bind(id).first<TickerRow>()
  return row ? toTicker(row) : null
}

/** Start date for a range, or null for "everything stored". */
function rangeStart(range: Range, today = new Date()): string | null {
  const days = RANGE_DAYS[range]
  if (days === null) return null
  const start = new Date(today)
  start.setUTCDate(start.getUTCDate() - days)
  return start.toISOString().slice(0, 10)
}

export async function getBars(db: D1Database, tickerId: string, range: Range): Promise<PriceBar[]> {
  const from = rangeStart(range)

  const statement = from
    ? db
        .prepare(
          'SELECT date, open, high, low, close, volume FROM prices WHERE ticker_id = ? AND date >= ? ORDER BY date',
        )
        .bind(tickerId, from)
    : db
        .prepare(
          'SELECT date, open, high, low, close, volume FROM prices WHERE ticker_id = ? ORDER BY date',
        )
        .bind(tickerId)

  const { results } = await statement.all<PriceBar>()
  return results
}

/**
 * Derives the headline numbers for a range. Percentage change is measured from
 * the first bar *inside* the window, so "1W" means the move over that week
 * rather than since the ticker was first collected.
 */
export function summarise(bars: PriceBar[]): TickerSeries['summary'] {
  if (bars.length === 0) return null

  const first = bars[0]!.close
  const last = bars[bars.length - 1]!.close
  const closes = bars.map((bar) => bar.close)

  return {
    first,
    last,
    changeAbsolute: last - first,
    // A zero opening price would make the percentage meaningless, not infinite.
    changePercent: first === 0 ? 0 : ((last - first) / first) * 100,
    low: Math.min(...closes),
    high: Math.max(...closes),
  }
}

export async function getSeries(
  db: D1Database,
  ticker: Ticker,
  range: Range,
): Promise<TickerSeries> {
  const bars = await getBars(db, ticker.id, range)
  return { ticker, bars, summary: summarise(bars) }
}

/**
 * Upserts bars in batches. D1 caps the number of statements per batch, and a
 * 5-year backfill is ~1800 rows per ticker, so writes are chunked.
 */
export async function upsertBars(
  db: D1Database,
  tickerId: string,
  bars: PriceBar[],
): Promise<number> {
  if (bars.length === 0) return 0

  const statement = db.prepare(
    `INSERT INTO prices (ticker_id, date, open, high, low, close, volume)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (ticker_id, date) DO UPDATE SET
       open = excluded.open, high = excluded.high, low = excluded.low,
       close = excluded.close, volume = excluded.volume`,
  )

  const CHUNK = 200
  let written = 0

  for (let index = 0; index < bars.length; index += CHUNK) {
    const chunk = bars.slice(index, index + CHUNK)
    await db.batch(
      chunk.map((bar) =>
        statement.bind(tickerId, bar.date, bar.open, bar.high, bar.low, bar.close, bar.volume),
      ),
    )
    written += chunk.length
  }

  return written
}
