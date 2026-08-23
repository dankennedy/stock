import { z } from 'zod'
import type { Ticker } from '#shared/types'
import { getProvider } from '#providers/index'
import { requireAccess } from '../../utils/access'
import { upsertBars } from '../../utils/queries'

const bodySchema = z.object({
  id: z
    .string()
    .min(1)
    .max(40)
    // Used in URLs and as a primary key, so keep it to a predictable slug.
    .regex(/^[a-z0-9-]+$/, 'id must be lowercase letters, digits and hyphens'),
  label: z.string().min(1).max(80),
  provider: z.enum(['yahoo', 'coingecko']),
  providerSymbol: z.string().min(1).max(40),
  currency: z.string().length(3).toUpperCase(),
  market: z.enum(['equity', 'crypto']),
  scale: z.number().positive().default(1),
  /** Years of history to pull immediately, so the new card is not blank. */
  backfillYears: z.number().int().min(0).max(10).default(5),
})

export default defineEventHandler(async (event) => {
  await requireAccess(event)
  const db = useDatabase(event)

  const body = await readValidatedBody(event, (raw) => bodySchema.safeParse(raw))
  if (!body.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid ticker',
      data: body.error.flatten(),
    })
  }

  const input = body.data
  const ticker: Ticker = { ...input, enabled: true }

  // Verify the symbol resolves *before* writing the row, so a typo cannot leave
  // a permanently empty ticker in the dashboard.
  const from = startDate(input.backfillYears)
  let bars
  try {
    bars = await getProvider(input.provider).fetchDailyBars(ticker, { from })
  } catch (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Provider could not resolve "${input.providerSymbol}": ${
        error instanceof Error ? error.message : String(error)
      }`,
    })
  }

  if (bars.length === 0) {
    throw createError({
      statusCode: 422,
      statusMessage: `Provider returned no data for "${input.providerSymbol}"`,
    })
  }

  await db
    .prepare(
      `INSERT INTO tickers (id, label, provider, provider_symbol, currency, market, scale, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)
       ON CONFLICT (id) DO UPDATE SET
         label = excluded.label, provider = excluded.provider,
         provider_symbol = excluded.provider_symbol, currency = excluded.currency,
         market = excluded.market, scale = excluded.scale, enabled = 1`,
    )
    .bind(
      ticker.id,
      ticker.label,
      ticker.provider,
      ticker.providerSymbol,
      ticker.currency,
      ticker.market,
      ticker.scale,
    )
    .run()

  const rows = await upsertBars(db, ticker.id, bars)

  return { ticker, rowsWritten: rows, from }
})

function startDate(years: number): string {
  const date = new Date()
  date.setUTCFullYear(date.getUTCFullYear() - years)
  return date.toISOString().slice(0, 10)
}
