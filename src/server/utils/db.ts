import type { H3Event } from 'h3'

/**
 * Resolves the D1 binding. On Workers, Nitro exposes bindings on the event
 * context; `wrangler dev` and `nuxt dev` (via nitro-cloudflare-dev) both
 * populate the same place, so there is one code path for local and deployed.
 */
export function useDatabase(event: H3Event): D1Database {
  const db = event.context.cloudflare?.env?.DB as D1Database | undefined
  if (!db) {
    throw createError({
      statusCode: 500,
      statusMessage:
        'D1 binding "DB" is unavailable. Run via `wrangler dev`, or check d1_databases in wrangler.jsonc.',
    })
  }
  return db
}
