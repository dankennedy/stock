/** Liveness plus a view of the most recent collection, for quick diagnosis. */
export default defineEventHandler(async (event) => {
  const db = useDatabase(event)

  const lastRun = await db
    .prepare(
      'SELECT started_at, finished_at, trigger, status, rows_written, detail FROM collection_runs ORDER BY started_at DESC LIMIT 1',
    )
    .first()

  const counts = await db
    .prepare('SELECT COUNT(*) AS tickers, (SELECT COUNT(*) FROM prices) AS bars FROM tickers')
    .first<{ tickers: number; bars: number }>()

  return { ok: true, counts, lastRun }
})
