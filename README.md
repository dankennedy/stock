# stock

Collects daily prices for a hand-picked list of tickers — equities and crypto —
stores them in Cloudflare D1, and serves a dashboard of historical charts with
selectable timeframes (1W / 1M / 1Y / 5Y / Max).

Runs entirely on Cloudflare's free tier: a Nuxt 4 app on Workers, D1 for
storage, and a Cron Trigger for daily collection.

## What it tracks

| Ticker       | Symbol    | Stored currency             | Source        |
| ------------ | --------- | --------------------------- | ------------- |
| Bitcoin      | `BTC-GBP` | GBP                         | Yahoo Finance |
| Avacta Group | `AVCT.L`  | GBP (normalised from pence) | Yahoo Finance |
| Tesla        | `TSLA`    | USD                         | Yahoo Finance |

Plus XRP, Amazon, NVIDIA, Cloudflare, SpaceX and Anthropic. Add more in code; see
[`docs/operations.md`](./docs/operations.md) §6.

## Quick start

Requires Node 26 (`nvm use`) and pnpm.

```bash
pnpm install
pnpm wrangler types                 # generates worker-configuration.d.ts

pnpm db:migrate:local               # create the schema in local D1
pnpm db:seed:local                  # insert the seed tickers
pnpm backfill --years 5             # writes .data/backfill.sql from Yahoo
pnpm wrangler d1 execute stock --local --file=.data/backfill.sql

pnpm build && pnpm preview          # http://localhost:8787
```

`pnpm dev` runs the Nuxt dev server, but D1 bindings are only present under
`wrangler dev` (`pnpm preview`), so use the latter for anything touching data.

## Scripts

| Command                          | Purpose                                         |
| -------------------------------- | ----------------------------------------------- |
| `pnpm dev`                       | Nuxt dev server (no D1 binding)                 |
| `pnpm build`                     | Build the Worker bundle into `.output/`         |
| `pnpm preview`                   | Serve the built Worker locally via Wrangler     |
| `pnpm check`                     | Lint, format check and typecheck                |
| `pnpm test`                      | Unit tests (Vitest)                             |
| `pnpm backfill`                  | Generate historical-price SQL from the provider |
| `pnpm db:migrate:{local,remote}` | Apply D1 migrations                             |
| `pnpm deploy`                    | Publish the Worker (CI normally does this)      |

## Architecture at a glance

```
Cron (22:30 UTC daily) ─→ prices:collect ─→ provider adapters ─→ D1
                                            (prices + FX)        │
                                                                 │ convert to GBP
Browser ─→ Nuxt SSR on Workers ─→ /api/series, /api/prices/:id ──┘  at each date's rate
```

- `src/providers/` — one adapter per data source behind a single interface
- `src/server/` — Nitro API routes, D1 queries, the collector, the cron task
- `src/app/` — Nuxt pages and components, including the SVG chart
- `src/db/` — migrations and seed SQL

Full detail in [`docs/`](./docs/README.md), which is maintained as the
persistent context for future work — start with
[`docs/repo-map.md`](./docs/repo-map.md).

## Deployment

Merging to `main` runs lint, typecheck, tests and build, applies D1 migrations and the ticker seed,
deploys the Worker, smoke-tests `/api/health`, and backfills history for new tickers. See
[`docs/operations.md`](./docs/operations.md) for the one-time Cloudflare setup
(D1 database, API token).

## Data source caveat

Prices come from Yahoo Finance's undocumented chart endpoint. It is the only
no-key source covering LSE equities, US equities and crypto with multi-year
daily history, but it carries no SLA and could change without notice. Providers
sit behind an adapter interface so switching means one new file — see
[`docs/data-providers.md`](./docs/data-providers.md).

This project is for personal price tracking. Nothing here is financial advice.
