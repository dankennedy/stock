# Operations

## Current deployment

|                       |                                                               |
| --------------------- | ------------------------------------------------------------- |
| URL                   | https://stock.dankennedy.workers.dev                          |
| Worker                | `stock`                                                       |
| D1 database           | `stock` — `617948f8-c72b-45b5-b7d7-7cad5f50b6f9`, region WEUR |
| Cron                  | `30 22 * * *` (22:30 UTC daily)                               |
| workers.dev subdomain | `dankennedy`                                                  |

Deployed 2026-08-23 with 4,344 daily bars loaded across the three seed tickers.

Automated deploys are verified: a merge to `main` migrates D1, deploys and
smoke-tests successfully.

There is no admin UI or sign-in (ADR-013); tickers are added in code, see step 6.

## One-time Cloudflare setup

All steps are **done**. They are kept for rebuilding from scratch; step 6 is
also how to add a ticker later.

### 1. Authenticate Wrangler

```bash
pnpm wrangler login
```

### 2. Create the D1 database

```bash
pnpm wrangler d1 create stock
```

Copy the printed `database_id` into `wrangler.jsonc`, replacing
`REPLACE_WITH_D1_DATABASE_ID`. Commit that — the id is not a secret.

### 3. Apply the schema and seed

```bash
pnpm db:migrate:remote
pnpm db:seed:remote
```

### 4. Load historical prices

```bash
pnpm backfill --years 5
pnpm wrangler d1 execute stock --remote --file=.data/backfill.sql
```

Roughly 5,600 rows: ~4,300 price bars across the three seed tickers, plus ~1,300
daily USD→GBP rates so non-sterling prices can be converted at each bar's own
date. Idempotent — safe to re-run.

### 5. First deploy

```bash
pnpm build
pnpm deploy
```

Note the `*.workers.dev` URL it prints.

### 6. Add a ticker

Tickers live in code. Add the entry to all three lists, which must stay in step:
`src/shared/tickers.ts`, `src/db/seed.sql` and `TICKERS` in
`scripts/backfill.ts`. Check the symbol first against
`https://query1.finance.yahoo.com/v8/finance/chart/<SYMBOL>` (needs a
browser-like `User-Agent`). Then load it into the live database:

Merging to `main` does the rest. The deploy applies `seed.sql`, then backfills
5 years of history for every enabled ticker with fewer than 30 bars. The
backfill runs after the smoke test, so a Yahoo failure fails the run without
blocking the Worker deploy; fix and re-run the workflow, or run it by hand:

```bash
pnpm backfill --years 5 --tickers <id>
pnpm wrangler d1 execute stock --remote --file=.data/backfill.sql
```

Omit `--tickers` to re-pull every ticker; it is idempotent.

### 7. Wire up CI deploys

Create an API token at **My Profile → API Tokens** with permissions:

| Permission                   | Level                                       |
| ---------------------------- | ------------------------------------------- |
| Account · Workers Scripts    | Edit                                        |
| Account · D1                 | Edit                                        |
| Account · Workers KV Storage | Edit (Wrangler uses it for asset manifests) |

Then add it to the repository:

```bash
gh secret set CLOUDFLARE_API_TOKEN --repo dankennedy/stock
```

All three (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `APP_URL`) are
**already set**, and a deploy has run green through them.

Two notes for when the token is next rotated:

- A Wrangler OAuth session **cannot** mint API tokens — the
  `/user/tokens/permission_groups` endpoint returns 9109 Unauthorized. The token
  must be created in the dashboard.
- `gh secret set` takes the secret _name_ as its argument and reads the _value_
  from stdin. Never pass a token as the argument: it becomes the secret's name
  and lands in shell history. Prefer the GitHub web UI, or
  `gh secret set NAME --repo … < file` followed by `shred -u file`.

The `deploy` workflow targets a `production` environment; create it under
**Settings → Environments** if you want an approval gate.

## Deploys

Merging to `main` runs: install → generate Workers types → lint → typecheck →
test → build → **apply D1 migrations** → deploy → smoke-test `/api/health`.

Migrations run before publish so new code never meets an old schema. The
`deploy-production` concurrency group prevents two deploys racing on D1.

## Runbooks

### Collection appears to have stopped

```bash
curl https://<app>/api/health
```

`lastRun` shows the most recent attempt with its status and error detail.

- `status: "failed"` on every ticker → the provider is likely blocking or has
  changed. See [data-providers.md](./data-providers.md#if-yahoo-breaks).
- `status: "partial"` → one symbol is bad, possibly delisted or renamed.
- `lastRun: null` or a stale `started_at` → the cron is not firing. Check that
  `triggers.crons` in `wrangler.jsonc` and `nitro.scheduledTasks` in
  `nuxt.config.ts` still match, and check the Worker's Cron Triggers tab.

Recovery is just a re-run — collection is idempotent, and the daily job requests
a 7-day window, so a single missed day self-heals the next night.

### Force a collection now

There is no on-demand endpoint since the admin routes were removed (ADR-013).
Re-run the backfill (step 6), which is idempotent and re-pulls every ticker and
the FX series.

### Test the cron locally

```bash
pnpm preview
curl "http://localhost:8787/__scheduled?cron=30+22+*+*+*"
```

### A gap in the history

Regenerate and re-apply the backfill; it upserts, so nothing duplicates:

```bash
pnpm backfill --years 5
pnpm wrangler d1 execute stock --remote --file=.data/backfill.sql
```

### Inspect the database

```bash
pnpm wrangler d1 execute stock --remote --command \
  "SELECT ticker_id, COUNT(*) n, MIN(date), MAX(date) FROM prices GROUP BY ticker_id"
```

Add `--local` for the local copy.

## Costs

Everything sits inside Cloudflare's free tier at this scale: 100k Worker
requests/day, 5 GB D1 storage with 5M row reads/day, and Access free for up to
50 users. Daily collection writes ~3–25 rows.
