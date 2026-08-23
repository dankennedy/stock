import { z } from 'zod'
import { requireAccess } from '../../utils/access'
import { collectPrices } from '../../utils/collector'

const bodySchema = z.object({
  tickerIds: z.array(z.string()).optional(),
  /** Inclusive start date, `YYYY-MM-DD`. Omit for the recent catch-up window. */
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
})

/** Runs collection on demand — for backfills and for retrying a failed cron. */
export default defineEventHandler(async (event) => {
  await requireAccess(event)
  const db = useDatabase(event)

  const body = await readValidatedBody(event, (raw) => bodySchema.safeParse(raw ?? {}))
  if (!body.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid request' })
  }

  return collectPrices(db, {
    trigger: body.data.from ? 'backfill' : 'manual',
    from: body.data.from,
    tickerIds: body.data.tickerIds,
  })
})
