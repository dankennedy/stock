import { collectPrices } from '../../utils/collector'

/**
 * Daily collection task. Invoked by the Cloudflare Cron Trigger declared in
 * wrangler.jsonc and wired through nitro.scheduledTasks in nuxt.config.ts.
 */
export default defineTask({
  meta: {
    name: 'prices:collect',
    description: 'Fetch and store recent daily closes for every enabled ticker',
  },

  async run({ payload }) {
    // Scheduled invocations have no H3 event, so the binding comes from the
    // module-scope Workers env rather than an event context.
    const { env } = await import('cloudflare:workers')
    const db = (env as unknown as { DB: D1Database }).DB

    const result = await collectPrices(db, {
      trigger: (payload?.trigger as 'cron' | 'manual') ?? 'cron',
      from: payload?.from as string | undefined,
    })

    console.info(
      `prices:collect ${result.status} — ${result.rowsWritten} rows across ${result.perTicker.length} ticker(s)`,
    )

    return { result }
  },
})
