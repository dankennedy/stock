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

**Re-checked 2026-12-04:** `vue-tsc` 3.3.14 (latest) still fails against
TypeScript 7.0.2 with the same `ERR_PACKAGE_PATH_NOT_EXPORTED`. Still pinned.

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

**Date:** 2026-08-23 · **Status:** **superseded by ADR-012**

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

---

## ADR-011 — Everything displayed in GBP, converted at read time

**Date:** 2026-08-23 · **Status:** accepted

The dashboard shows every figure in GBP to two decimal places. Non-GBP tickers
keep their **source currency in the database** and are converted on the way out,
using the FX rate for each bar's own date.

A new `fx_rates` table holds daily `GBP per 1 unit of quote` rates, collected
from Yahoo's `USDGBP=X` pair — which quotes GBP per USD directly, so no
reciprocal arithmetic and no compounding rounding.

**Converted on read rather than at ingest**, because:

- the source data stays intact and auditable — you can always see what Tesla
  actually closed at in dollars,
- a wrong or revised rate can be corrected by re-collecting FX, without
  re-fetching years of prices,
- the display currency stays a presentation choice rather than being baked
  irreversibly into storage.

Rates are **forward-filled** from the most recent earlier rate, because FX does
not quote every calendar day — there are Fridays with no quote, and crypto bars
exist on weekends. Bars with no rate at or before their date are dropped rather
than converted with a fabricated rate; in practice this cannot happen, as the FX
series starts before any price series it converts.

Volume is a unit count, not money, and is never converted — same rule as
`scale`.

**Consequence:** two distinct normalisation mechanisms, which must not be
confused. `scale` is a **unit** conversion within one currency, applied at
ingest (GBX → GBP). FX is a **currency** conversion, applied at read. A failed
FX collection marks the run `partial`, because conversion silently falls back to
the last known rate and a stale rate must stay visible.

---

## ADR-012 — Google sign-in restricted to one account, replacing Cloudflare Access

**Date:** 2026-08-23 · **Status:** superseded by ADR-013 · **Supersedes ADR-009**

The admin area is gated by a first-party session cookie, issued only after
Google asserts an identity whose **verified** email matches a single configured
address.

Replaces Cloudflare Access (ADR-009) at the user's request. The trade-off is
real and worth stating: Access rejected unauthorised traffic at the edge before
it reached the Worker, whereas this runs auth inside the application. In
exchange, the whole flow is visible in the repository, there is no Zero Trust
dashboard to configure, and the permitted account is a single config value.

Implementation notes, all security-relevant:

- **OAuth authorization-code flow** with a client secret. `state` guards CSRF and
  `nonce` binds the returned `id_token` to the redirect we initiated; both live
  in a signed, 10-minute, HttpOnly cookie, so no server-side session store is
  needed.
- **The `id_token` is verified** against Google's JWKS — signature, issuer and
  audience — not merely decoded.
- **`email_verified` must be true.** An unverified address could be claimed by
  someone who does not own it.
- **The allow-list is re-checked on every request**, not just at sign-in, so
  changing it immediately invalidates a live session.
- **Sessions last 12 hours** and are HttpOnly, `SameSite=Lax`, and `Secure` over
  HTTPS.
- **Post-login redirects are restricted** to same-site absolute paths, so
  `?redirect=` cannot bounce a signed-in user off-origin. Backslashes are
  rejected too, since browsers may normalise them to slashes.
- **Fails closed.** Missing configuration returns 503, never open access, and a
  session secret shorter than 32 characters is refused.

**The permitted address is configuration, not source.** This repository is
public, and a personal email address does not belong in it — it is set as the
`NUXT_ALLOWED_EMAIL` Worker secret.

**Consequence:** four secrets to configure instead of two
(`NUXT_GOOGLE_CLIENT_ID`, `NUXT_GOOGLE_CLIENT_SECRET`, `NUXT_SESSION_SECRET`,
`NUXT_ALLOWED_EMAIL`), and a Google Cloud OAuth client whose redirect URI must
match the deployment exactly.

## ADR-013 — No admin UI; tickers are managed in code

**Date:** 2026-12-04 · **Status:** accepted · **Supersedes ADR-012**

Removed `/admin`, the `/api/admin/*` and `/api/auth/*` routes, Google sign-in
and the `jose` dependency. Tickers are added by editing the seed list and
backfill script, then applying both to D1 (operations.md §6).

For a single-user tracker whose ticker list changes rarely, a code change is
simpler than maintaining an OAuth client, four secrets and an authenticated
write surface on a public Worker. The sign-in was never configured in
production, so nothing live is lost.

**Consequence:** the app is read-only. There is no on-demand collection
endpoint; re-running the idempotent backfill covers that need.
