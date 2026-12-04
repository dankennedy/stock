# Repository map

Pre-computed so no discovery pass is needed. Accurate as of 2026-08-23.

## Layout

```
stock/
├── AGENTS.md                  Technical context for agents (CLAUDE.md symlinks here)
├── README.md                  Human-facing overview and quick start
├── nuxt.config.ts             srcDir/serverDir overrides, Nitro Cloudflare preset, cron task
├── wrangler.jsonc             Worker name, D1 binding, assets, cron trigger, observability
├── pnpm-workspace.yaml        pnpm build allowlist (NOT package.json, on pnpm 10+)
├── vitest.config.ts           Test config + the #shared / #providers aliases
├── tsconfig.json              Project references into .nuxt/*
├── .oxlintrc.json             oxlint rules
├── .nvmrc                     Node 26
├── docs/                      This directory
├── scripts/
│   └── backfill.ts            Standalone: fetches history, emits SQL for wrangler
├── .github/workflows/
│   ├── ci.yml                 PRs: lint, typecheck, test, build
│   └── deploy.yml             main: check, migrate D1, deploy, smoke-test
└── src/
    ├── tests/                 Vitest specs (config stays at the root)
    │   ├── format.test.ts     GBP 2dp formatting, percent, UTC dates
    │   ├── summarise.test.ts  Range summary maths, incl. divide-by-zero
    │   ├── yahoo.test.ts      Adapter parsing, scaling, dedupe, error paths
    │   ├── fx.test.ts         FX pair choice, bad-rate rejection, ordering
    │   └── urls.test.ts       safeRedirect open-redirect guard
    ├── public/                Static assets served at the site root
    ├── shared/                Isomorphic — safe on client and server
    │   ├── types.ts           Ticker, PriceBar, Range, RANGE_DAYS, TickerSeries
    │   ├── tickers.ts         SEED_TICKERS (mirrors src/db/seed.sql)
    │   └── format.ts          formatPrice, formatAxisValue, formatPercent, toIsoDay
    ├── providers/             Market-data adapters
    │   ├── types.ts           PriceProvider interface, ProviderError
    │   ├── http.ts            fetchJson with UA + bounded retry/backoff
    │   ├── yahoo.ts           Yahoo chart endpoint (the one in use)
    │   ├── fx.ts              Daily <CUR>GBP=X rates for currency conversion
    │   ├── coingecko.ts       Fallback for coins Yahoo lacks (365-day cap)
    │   └── index.ts           getProvider registry
    ├── db/
    │   ├── migrations/0001_initial.sql   tickers, prices, collection_runs
    │   ├── migrations/0002_fx_rates.sql  daily GBP conversion rates
    │   └── seed.sql           Idempotent seed of the eight tickers
    ├── server/
    │   ├── utils/db.ts        useDatabase(event) — resolves the D1 binding
    │   ├── utils/queries.ts   listTickers, getSeries, summarise, upsertBars
    │   ├── utils/collector.ts collectPrices — the collection orchestrator
    │   ├── utils/auth.ts      requireAdmin — Google OAuth session, single account
    │   ├── utils/urls.ts      callbackUrl, safeRedirect (open-redirect guard)
    │   ├── tasks/prices/collect.ts       The cron task
    │   └── api/
    │       ├── health.get.ts             Liveness + last collection run
    │       ├── tickers.get.ts            Enabled tickers
    │       ├── series.get.ts             All tickers for one range (dashboard)
    │       ├── prices/[id].get.ts        One ticker for one range
    │       ├── auth/login.get.ts         Starts the Google OAuth flow
    │       ├── auth/callback.get.ts      Verifies id_token, issues the session
    │       ├── auth/logout.post.ts       Clears the session cookie
    │       ├── auth/me.get.ts            Current identity, or null
    │       └── admin/                    All require requireAdmin (Google session)
    │           ├── tickers.get.ts        Incl. disabled
    │           ├── tickers.post.ts       Add + verify symbol + backfill
    │           ├── tickers/[id].delete.ts Soft delete (?purge=true to drop bars)
    │           └── collect.post.ts       Run collection on demand
    └── app/
        ├── app.vue
        ├── assets/css/main.css           Design tokens, light + dark
        ├── pages/index.vue               Dashboard (small multiples)
        ├── pages/[id].vue                Ticker detail + data table
        ├── pages/admin.vue               Ticker management
        └── components/
            ├── PriceChart.vue            Hand-rolled SVG line chart + crosshair
            ├── TickerCard.vue            Card: hero figure, delta, chart
            ├── RangeSelector.vue         1W/1M/1Y/5Y/Max
            ├── DeltaBadge.vue            Signed % with an arrow glyph
            └── BarTable.vue              Accessible table view of the bars
```

Only three directories sit at the top level: `src/` (all source, tests
included), `scripts/` (standalone operational scripts) and `docs/`. Everything
else at the root is configuration.

## Commands

```bash
pnpm install
pnpm wrangler types          # REQUIRED in a fresh clone before typecheck
pnpm check                   # lint + format:check + typecheck
pnpm test
pnpm build
pnpm preview                 # wrangler dev — the only mode with a D1 binding
```

## Key facts

- Live at **https://stock.dankennedy.workers.dev**.
- Worker name: `stock`. D1 database name: `stock`, binding `DB`, id
  `617948f8-c72b-45b5-b7d7-7cad5f50b6f9`.
- Cron: `30 22 * * *` (22:30 UTC daily), declared in **both** `wrangler.jsonc`
  and `nuxt.config.ts`.
- Bundle size at first deploy: ~776 kB raw / ~263 kB gzip.
- Seeded history: 4,344 daily bars across three tickers (5 years); five more
  added 2026-12-04 (XRP, AMZN, NVDA, NET, SPCX), ~5,700 bars.
- Local D1 state lives in `.wrangler/` (gitignored).
- Remote: `git@github.com:dankennedy/stock.git` (personal account, public).
  `main` is protected — PR + passing `check` job required. Pushes need the
  repo-local `core.sshCommand` override; see AGENTS.md § Git workflow.

## Data model

```
tickers(id PK, label, provider, provider_symbol, currency, market, scale, enabled, created_at)
prices(ticker_id FK, date, open, high, low, close, volume)   PK (ticker_id, date), WITHOUT ROWID
collection_runs(id PK, started_at, finished_at, trigger, status, rows_written, detail)
fx_rates(quote, date, rate)                                  PK (quote, date), WITHOUT ROWID
```

`fx_rates.rate` is **GBP per 1 unit of `quote`** — a direct multiplier. Prices
are stored in their source currency and converted on read (ADR-011).

`close` is the only non-null price column — CoinGecko returns a single daily
price with no OHLC, so those columns are genuinely optional.
