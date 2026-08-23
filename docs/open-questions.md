# Open questions and known gaps

## Open

### Cross-ticker comparison

The dashboard deliberately cannot compare tickers (ADR-007 — no shared axis for
£57,000 and £0.68). If that comparison is ever wanted, the correct form is a
single chart with every series **indexed to 100 at the window start**, not a
second axis. Not built; no one has asked for it.

### Intraday granularity

Collection is daily-close only, so the 1W view has ~5–8 points. Hourly
collection during market hours was considered and deferred as more API calls and
more rate-limit risk for little benefit on a personal tracker. The schema would
need a timestamp rather than a date column.

### Currency normalisation

Tesla is stored in USD and shown in USD. There is no FX conversion, so the
dashboard mixes £ and $. Adding a GBP view would need an FX rate series — itself
another provider and another table.

### Retention

Nothing is ever deleted. At ~1,100 bars/ticker/year, D1's 5 GB free limit is
effectively unreachable, so no retention policy exists yet.

### Alerting

A failed collection is visible at `/api/health` and in the admin page, but
nothing pushes a notification. A Worker email/webhook on `status = 'failed'` is
the obvious next step if silent gaps become a problem.

## Known gaps

- **`SEED_TICKERS` is duplicated** in `src/shared/tickers.ts`,
  `src/db/seed.sql`, and `scripts/backfill.ts`. The script is standalone by
  design (ADR-010), so the duplication is deliberate but does need manual
  syncing when a seed ticker changes.
- **Row types are hand-written** in `src/server/utils/queries.ts` and are not
  checked against the migrations (ADR-008). A schema change needs a matching
  type edit.
- **The cron expression lives in two files** and must match — `wrangler.jsonc`
  and `nuxt.config.ts`. Nothing enforces this.
- **No end-to-end test** of the cron path. The collector's provider parsing and
  summary maths are unit-tested; the scheduled handler is only verified by
  running collection manually.
- **`vue-tsc` blocks TypeScript 7** (ADR-004). Revisit periodically.

## Resolved

- _Which provider covers LSE, US equities and GBP crypto with 5 years of history
  and no API key?_ → Yahoo Finance (ADR-002), verified against all three
  symbols.
- _Can CoinGecko serve the 5-year Bitcoin chart?_ → No, 365-day free-tier cap
  (ADR-003).
- _Use `rolldown-vite` for the oxc bundler?_ → Unnecessary; Vite 8 ships
  Rolldown natively (ADR-005).
