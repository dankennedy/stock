import type { Ticker } from '#shared/types'
import { DISPLAY_CURRENCY } from '#shared/types'
import { getProvider } from '#providers/index'
import { fetchFxRates } from '#providers/fx'
import { listTickers, upsertBars, upsertFxRates } from './queries'

export type CollectionTrigger = 'cron' | 'manual' | 'backfill'

export interface CollectionResult {
  runId: number | null
  status: 'success' | 'partial' | 'failed'
  rowsWritten: number
  perTicker: Array<{ tickerId: string; rows: number; error?: string }>
  /** One entry per non-GBP currency in use, e.g. `USD`. */
  fx: Array<{ quote: string; rows: number; error?: string }>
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

  // FX first: prices are converted to GBP on read, so a newly collected ticker
  // in a new currency would otherwise return no bars until the next run.
  const fx: CollectionResult['fx'] = []
  for (const quote of currenciesNeedingFx(tickers)) {
    try {
      const rates = await fetchFxRates(quote, { from })
      const rows = await upsertFxRates(db, quote, rates)
      rowsWritten += rows
      fx.push({ quote, rows })
    } catch (error) {
      fx.push({
        quote,
        rows: 0,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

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
  const fxFailures = fx.filter((entry) => entry.error).length

  // A failed FX fetch is never "success": conversion silently falls back to the
  // last known rate, so a stale rate must still be visible as a partial run.
  const status: CollectionResult['status'] =
    failures === perTicker.length && perTicker.length > 0
      ? 'failed'
      : failures > 0 || fxFailures > 0
        ? 'partial'
        : 'success'

  await closeRun(db, runId, status, rowsWritten, perTicker, fx)

  return { runId, status, rowsWritten, perTicker, fx }
}

/** Distinct source currencies that need a GBP rate. */
function currenciesNeedingFx(tickers: Ticker[]): string[] {
  return [
    ...new Set(
      tickers.map((ticker) => ticker.currency).filter((currency) => currency !== DISPLAY_CURRENCY),
    ),
  ]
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
  fx: CollectionResult['fx'],
): Promise<void> {
  if (runId === null) return

  const errors = [
    ...perTicker.filter((entry) => entry.error).map((entry) => `${entry.tickerId}: ${entry.error}`),
    ...fx.filter((entry) => entry.error).map((entry) => `fx ${entry.quote}: ${entry.error}`),
  ]
  const detail =
    errors.length > 0
      ? errors.join('; ')
      : `${perTicker.length} ticker(s) and ${fx.length} FX series collected`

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
