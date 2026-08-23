import { z } from 'zod'
import { RANGES, type Range } from '#shared/types'
import { getSeries, getTicker } from '../../utils/queries'

const querySchema = z.object({
  range: z.enum(RANGES as unknown as [Range, ...Range[]]).default('1m'),
})

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Missing ticker id' })

  const parsed = querySchema.safeParse(getQuery(event))
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: `Invalid range. Expected one of: ${RANGES.join(', ')}`,
    })
  }

  const db = useDatabase(event)
  const ticker = await getTicker(db, id)
  if (!ticker) throw createError({ statusCode: 404, statusMessage: `Unknown ticker: ${id}` })

  // Prices only change once a day, so a short edge cache absorbs repeated
  // range switching in the UI without making the data feel stale.
  setResponseHeader(event, 'cache-control', 'public, max-age=300, stale-while-revalidate=3600')

  return getSeries(db, ticker, parsed.data.range)
})
