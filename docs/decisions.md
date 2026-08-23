# Decision log

Append-only. Supersede an ADR with a new one rather than editing its decision.

---

## ADR-001 — Nuxt 4 on Cloudflare Workers

**Date:** 2026-08-23 · **Status:** accepted

Full-stack Nuxt 4 with the Nitro `cloudflare_module` preset. Server routes read
D1 directly; pages server-render.

Considered a Vue 3 SPA plus a separate Hono API on the same Worker (simpler
separation, no SSR) and SvelteKit (better Workers ergonomics). Nuxt won on the
stated Nuxt/Vue preference plus a single deploy artefact.

**Consequence:** the whole app is one Worker — SSR, API and cron handler.

---

## ADR-002 — Yahoo Finance as the price source, behind an adapter

**Date:** 2026-08-23 · **Status:** accepted

Yahoo's undocumented `v8/finance/chart` endpoint, wrapped by a `PriceProvider`
interface.

Verified before committing: `AVCT.L`, `BTC-GBP` and `TSLA` all return HTTP 200
with 5 full years of daily bars and no API key.

Alternatives failed on coverage: Twelve Data and Finnhub restrict LSE to paid
tiers, and Alpha Vantage's free tier (~25 requests/day) cannot backfill several
tickers. Detail in [data-providers.md](./data-providers.md).

**Consequence:** no SLA, and the endpoint could change without notice. Mitigated
by the adapter interface — swapping providers is one new file plus a ticker row
update.

---

## ADR-003 — Bitcoin routed through Yahoo, not CoinGecko

**Date:** 2026-08-23 · **Status:** accepted

CoinGecko is the obvious "official API" choice for crypto, but its free tier caps
historical data at **365 days**, which cannot fill the required 5-year chart.
Yahoo serves `BTC-GBP` with 1,827 daily bars over five years.

The CoinGecko adapter is kept, unused by the seed tickers, as the documented
migration target for coins Yahoo does not list.

**Consequence:** one provider covers all three seed tickers.

---

## ADR-004 — TypeScript pinned to 6.x

**Date:** 2026-08-23 · **Status:** accepted

TypeScript 7.0.2 (the native Go compiler) is current, and was the initial choice
for build speed. It does not work here: `vue-tsc` 3.3.11 shells out to
`typescript/lib/tsc`, which TS7's package no longer exports —
`ERR_PACKAGE_PATH_NOT_EXPORTED`. No published `vue-tsc` supports TS7 yet.

Dropping `vue-tsc` would mean **no typechecking of Vue templates at all**, which
is a worse trade than a slower typecheck in a Vue app.

**Consequence:** `typescript@^6.0.3`. Revisit when `vue-tsc` declares TS7
support. Lint and bundling are unaffected — oxlint and Vite 8/Rolldown still
provide the oxc-based speed.

---

## ADR-005 — Vite 8 provides Rolldown/oxc natively; no `rolldown-vite`

**Date:** 2026-08-23 · **Status:** accepted

Initially added `pnpm.overrides.vite: npm:rolldown-vite` to get the oxc bundler.
npm reports that package as deprecated: _"Use this package to migrate from Vite 7
to Vite 8."_ Vite 8 ships Rolldown natively, and Nuxt 4.5.2 already resolves
`vite@8.2.2` with `rolldown@1.2.5`.

**Consequence:** the override was removed. Do not re-add `rolldown-vite`.

---

## ADR-006 — Hand-rolled SVG charts, no charting library

**Date:** 2026-08-23 · **Status:** accepted

`PriceChart.vue` is ~150 lines of SVG. ECharts + vue-echarts was the initial
plan; `@nuxt/ui` was going to provide components.

Both were dropped. A single-series line chart with a crosshair does not need a
charting library, and both dependencies fought the design-token palette while
adding significant weight to a Worker bundle.

Palette follows the validated reference from the `dataviz` skill. Validator
results for the colours actually used:

- series accent `#2a78d6` (light) / `#3987e5` (dark): **PASS** on lightness band,
  chroma floor and ≥3:1 contrast in both modes.
- the up/down delta pair (`#006300`/`#0ca30c` vs `#d03b3b`) fails a categorical
  CVD gate, as any red/green pair does. It is a **status** encoding, not a series
  encoding, and always ships with an arrow glyph and a signed number, which is
  the documented icon-plus-label mitigation.

**Consequence:** total bundle ~263 kB gzip. Charts are theme-aware and SSR with
no hydration cost.

---

## ADR-007 — One chart per ticker, never a combined chart

**Date:** 2026-08-23 · **Status:** accepted

Bitcoin trades near £57,000 and Avacta near £0.68. A shared axis is unreadable
and a dual axis is a well-known misinformation pattern, so the dashboard uses
small multiples with an independent axis per card. The dashboard states
explicitly that values are not comparable across cards.

**Consequence:** cross-ticker comparison is not supported. If it is ever wanted,
the correct form is indexing every series to 100 at the window start — a
different chart, not a second axis. Tracked in
[open-questions.md](./open-questions.md).

---

## ADR-008 — Raw SQL, no ORM

**Date:** 2026-08-23 · **Status:** accepted

Drizzle was considered. The schema is three tables and the queries are a handful
of hand-written statements; `wrangler d1 migrations` already handles versioning.
An ORM would add build weight and a second migration mechanism for no benefit at
this size.

**Consequence:** row types are declared by hand in `src/server/utils/queries.ts`
and must be kept in step with the migrations.

---

## ADR-009 — Cloudflare Access for the admin surface

**Date:** 2026-08-23 · **Status:** accepted

The dashboard is public; ticker management is not. Access enforces the policy at
the edge, and the Worker additionally verifies the JWT against the team JWKS.

Rejected a single shared secret in a Worker secret: it would mean writing and
trusting hand-rolled session handling for no gain, given Access is free at this
scale.

**Consequence:** a `jose` dependency, and two secrets to configure
(`NUXT_ACCESS_TEAM_DOMAIN`, `NUXT_ACCESS_AUD`). `requireAccess` fails closed at
503 when they are absent.

---

## ADR-010 — Backfill generates SQL rather than calling the API

**Date:** 2026-08-23 · **Status:** accepted

`scripts/backfill.ts` writes a `.sql` file for `wrangler d1 execute` instead of
POSTing to the deployed admin endpoint.

Keeps ~4,300 upserts off the Worker's CPU-time budget, needs no Access token,
and the generated file is re-runnable and reviewable. The script is deliberately
standalone — it imports nothing from `src/`, so it runs with plain `node`.

**Consequence:** the seed ticker list is duplicated in `scripts/backfill.ts` and
must be kept in step with `src/shared/tickers.ts`.
