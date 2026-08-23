# Architecture

## Overview

```
                    ┌──────────────────────────────┐
 Cron 22:30 UTC ───▶│ prices:collect (Nitro task)  │
                    └──────────────┬───────────────┘
                                   │
                    ┌──────────────▼───────────────┐
                    │ collectPrices()              │
                    │  · list enabled tickers      │
                    │  · per ticker, sequentially  │
                    │  · record a collection_run   │
                    └──────────────┬───────────────┘
                                   │
                    ┌──────────────▼───────────────┐      ┌──────────────────┐
                    │ PriceProvider adapter        │─────▶│ Yahoo / CoinGecko│
                    └──────────────┬───────────────┘      └──────────────────┘
                                   │ upsert (ticker_id, date)
                    ┌──────────────▼───────────────┐
                    │ Cloudflare D1 (SQLite)       │
                    └──────────────▲───────────────┘
                                   │
 Browser ──▶ Nuxt SSR on Workers ──┘
             /api/series?range=…
             /api/prices/:id?range=…
```

Everything is one Worker: SSR, the API, and the scheduled handler.

## Collection

`collectPrices` is the single entry point, used by the cron task, the admin
"collect now" button, and backfills. It:

1. Opens a `collection_runs` row with status `running`.
2. Fetches each enabled ticker **sequentially** — the providers are unofficial
   or rate-limited, and three tickers do not justify risking a 429.
3. Upserts bars in chunks of 200 statements per D1 batch.
4. Closes the run as `success`, `partial` (some tickers failed) or `failed`.

A failure on one ticker never aborts the others. Audit logging is best-effort
and never blocks collection.

### Why a 7-day catch-up window

The daily run requests the **last 7 days**, not just yesterday. A missed run, a
late exchange correction, or a bank holiday then self-heals on the next run
rather than leaving a permanent hole. The composite primary key makes the
overlapping writes free.

## Storage

One row per ticker per UTC calendar day. `PRIMARY KEY (ticker_id, date)` with
`WITHOUT ROWID` means:

- collection is idempotent — re-running any day upserts,
- range queries (`WHERE ticker_id = ? AND date >= ?`) are served by the primary
  key directly, with no secondary index needed.

Values are stored already normalised to the ticker's `currency`, so the read
path never has to know that LSE quotes pence. `scale` is applied at ingest, to
prices only — never to volume, which is a share count.

## Read path

Two endpoints, both cached at the edge for 5 minutes with a 1-hour
`stale-while-revalidate` — prices change once a day, so switching timeframes
should not re-hit D1 every time.

- `/api/series?range=…` returns every enabled ticker in one round trip. The
  dashboard needs all of them, and D1 latency dominates, so batching beats one
  request per card.
- `/api/prices/:id?range=…` serves the detail page.

Ranges are lookback windows in days (`RANGE_DAYS`), with `max` meaning
everything stored. Percentage change is measured from the first bar **inside**
the window, so "1W" is the move over that week rather than since inception.

## Rendering

Small multiples: **one chart per ticker, one series per chart, one price axis**.
This is not a stylistic choice — Bitcoin (~~£57,000) and Avacta (~~£0.68) share no
scale, and putting them on one chart would force a dual axis.

`PriceChart.vue` is hand-rolled SVG rather than a charting library. A
single-series line chart with a crosshair is ~150 lines, server-renders with no
hydration cost, carries the design tokens exactly, and keeps the Worker bundle
small.

The SVG coordinate space is passed in as `width`, because the viewBox scales to
the container: a coordinate space far from the real rendered width makes strokes
hairline-thin and label text illegible. Cards use 360; the detail page uses 1040.

## Admin and auth

`/admin` sits behind Cloudflare Access. Every `/api/admin/*` route independently
verifies the `Cf-Access-Jwt-Assertion` JWT against the team's JWKS —
belt-and-braces, because the edge policy is the only thing stopping direct
Worker access otherwise (a preview URL or a later custom hostname would bypass
it).

`requireAccess` **fails closed**: if the team domain or audience is unset it
returns 503 rather than allowing the request. A missing secret can never
silently open the admin surface.

Adding a ticker verifies the symbol against the provider _before_ writing the
row, so a typo cannot leave a permanently blank card. Removal is a soft delete
by default — history is expensive to re-fetch from an unofficial provider.
