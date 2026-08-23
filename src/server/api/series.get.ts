import { z } from 'zod'
import { RANGES, type Range } from '#shared/types'
import { getSeries, listTickers } from '../utils/queries'

const querySchema = z.object({
  range: z.enum(RANGES as unknown as [Range, ...Range[]]).default('1m'),
})

/**
 * Every enabled ticker's series for one range, in a single round trip. The
 * dashboard needs all of them at once, and D1 latency dominates, so batching
 * here is much faster than one request per card.
 */
export default defineEventHandler(async (event) => {
  const parsed = querySchema.safeParse(getQuery(event))
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: `Invalid range. Expected one of: ${RANGES.join(', ')}`,
    })
  }

  const db = useDatabase(event)
  const tickers = await listTickers(db)
  const series = await Promise.all(
    tickers.map((ticker) => getSeries(db, ticker, parsed.data.range)),
  )

  setResponseHeader(event, 'cache-control', 'public, max-age=300, stale-while-revalidate=3600')

  return { range: parsed.data.range, series }
})
