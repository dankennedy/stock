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

**Still outstanding:** Cloudflare Access for `/admin`, so those routes currently
return 503. Covered in step 6 below.

## One-time Cloudflare setup

Steps 1–5 and 7 are **done**. They are kept for rebuilding from scratch. Only
step 6 (Cloudflare Access) is outstanding, and it needs a browser.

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

Roughly 4,300 rows across the three seed tickers. Idempotent — safe to re-run.

### 5. First deploy

```bash
pnpm build
pnpm deploy
```

Note the `*.workers.dev` URL it prints.

### 6. Protect /admin with Cloudflare Access

In the Cloudflare dashboard, under **Zero Trust → Access → Applications**:

1. Add a **self-hosted** application covering the Worker hostname, with paths
   `/admin` and `/api/admin/*`.
2. Add a policy: action **Allow**, rule **Emails** → your email address.
3. From the application's overview, copy the **Application Audience (AUD) tag**.
4. Note your team domain — `<team>.cloudflareaccess.com`.

Then set the two Worker secrets:

```bash
pnpm wrangler secret put NUXT_ACCESS_TEAM_DOMAIN   # e.g. myteam.cloudflareaccess.com
pnpm wrangler secret put NUXT_ACCESS_AUD           # the AUD tag
```

Until both are set, every `/api/admin/*` route returns **503** by design —
`requireAccess` fails closed so a missing secret can never expose the admin
surface.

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

From `/admin`, use **Run collection now**. Or:

```bash
curl -X POST https://<app>/api/admin/collect \
  -H 'content-type: application/json' -d '{}'
```

(Requires an Access session.) To re-pull a specific window:

```bash
curl -X POST https://<app>/api/admin/collect \
  -H 'content-type: application/json' \
  -d '{"from":"2026-01-01","tickerIds":["avct-l"]}'
```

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
