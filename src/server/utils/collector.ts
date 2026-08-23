import type { Ticker } from '#shared/types'
import { getProvider } from '#providers/index'
import { listTickers, upsertBars } from './queries'

export type CollectionTrigger = 'cron' | 'manual' | 'backfill'

export interface CollectionResult {
  runId: number | null
  status: 'success' | 'partial' | 'failed'
  rowsWritten: number
  perTicker: Array<{ tickerId: string; rows: number; error?: string }>
}

export interface CollectOptions {
  trigger: CollectionTrigger
  /** Inclusive start date. Omit to collect a short recent window. */
  from?: string
  /** Restrict to these ticker ids. Omit for every enabled ticker. */
  tickerIds?: string[]
}

/**
 * Recent window for the daily cron. Deliberately wider than one day so a
 * missed run, a late exchange correction or a bank holiday self-heals on the
 * next run instead of leaving a permanent gap.
 */
const CATCHUP_DAYS = 7

export async function collectPrices(
  db: D1Database,
  options: CollectOptions,
): Promise<CollectionResult> {
  const startedAt = new Date().toISOString()

  const runId = await openRun(db, startedAt, options.trigger)

  let tickers = await listTickers(db)
  if (options.tickerIds?.length) {
    const wanted = new Set(options.tickerIds)
    tickers = tickers.filter((ticker) => wanted.has(ticker.id))
  }

  const from = options.from ?? defaultFrom()
  const perTicker: CollectionResult['perTicker'] = []
  let rowsWritten = 0

  // Sequential rather than parallel: these are unofficial/rate-limited APIs and
  // a handful of tickers does not justify risking a 429 on every run.
  for (const ticker of tickers) {
    try {
      const rows = await collectOne(db, ticker, from)
      rowsWritten += rows
      perTicker.push({ tickerId: ticker.id, rows })
    } catch (error) {
      // One bad ticker must not abort the others — record it and continue.
      perTicker.push({
        tickerId: ticker.id,
        rows: 0,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  const failures = perTicker.filter((entry) => entry.error).length
  const status: CollectionResult['status'] =
    failures === 0 ? 'success' : failures === perTicker.length ? 'failed' : 'partial'

  await closeRun(db, runId, status, rowsWritten, perTicker)

  return { runId, status, rowsWritten, perTicker }
}

async function collectOne(db: D1Database, ticker: Ticker, from: string): Promise<number> {
  const bars = await getProvider(ticker.provider).fetchDailyBars(ticker, { from })
  return upsertBars(db, ticker.id, bars)
}

function defaultFrom(): string {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() - CATCHUP_DAYS)
  return date.toISOString().slice(0, 10)
}

async function openRun(
  db: D1Database,
  startedAt: string,
  trigger: CollectionTrigger,
): Promise<number | null> {
  try {
    const row = await db
      .prepare(
        `INSERT INTO collection_runs (started_at, trigger, status) VALUES (?, ?, 'running') RETURNING id`,
      )
      .bind(startedAt, trigger)
      .first<{ id: number }>()
    return row?.id ?? null
  } catch (error) {
    // Audit logging is best-effort; never let it block collection.
    console.error('failed to open collection run', error)
    return null
  }
}

async function closeRun(
  db: D1Database,
  runId: number | null,
  status: CollectionResult['status'],
  rowsWritten: number,
  perTicker: CollectionResult['perTicker'],
): Promise<void> {
  if (runId === null) return

  const errors = perTicker.filter((entry) => entry.error)
  const detail =
    errors.length > 0
      ? errors.map((entry) => `${entry.tickerId}: ${entry.error}`).join('; ')
      : `${perTicker.length} ticker(s) collected`

  try {
    await db
      .prepare(
        'UPDATE collection_runs SET finished_at = ?, status = ?, rows_written = ?, detail = ? WHERE id = ?',
      )
      .bind(new Date().toISOString(), status, rowsWritten, detail.slice(0, 2000), runId)
      .run()
  } catch (error) {
    console.error('failed to close collection run', error)
  }
}
