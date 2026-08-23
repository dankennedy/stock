# Market data providers

## The constraint

The tracked list spans three different worlds: an **LSE small-cap** (Avacta), a
**US equity** (Tesla), and a **crypto pair priced in GBP** (BTC/GBP). Plus a
requirement for **5 years of daily history**. Most free APIs cover one or two of
those, not all three.

## Comparison

| Provider                               | LSE              | US equities | Crypto in GBP | 5y history                   | Key      | Verdict                          |
| -------------------------------------- | ---------------- | ----------- | ------------- | ---------------------------- | -------- | -------------------------------- |
| **Yahoo Finance** (`v8/finance/chart`) | yes              | yes         | yes           | yes                          | none     | **In use**                       |
| CoinGecko                              | n/a              | n/a         | yes           | **no — 365-day cap on free** | optional | Fallback for crypto only         |
| Twelve Data                            | paid tiers only  | yes         | yes           | yes                          | yes      | Rejected: LSE behind paywall     |
| Alpha Vantage                          | yes (`AVCT.LON`) | yes         | yes           | yes                          | yes      | Rejected: ~25 req/day free       |
| Finnhub                                | limited          | yes         | yes           | partial                      | yes      | Rejected: international coverage |

## Verification (2026-08-23)

All three seed symbols confirmed working against the live endpoint before the
stack was committed:

| Symbol    | HTTP | Daily bars | Range                   | Reported currency |
| --------- | ---- | ---------- | ----------------------- | ----------------- |
| `AVCT.L`  | 200  | 1,262      | 2021-08-23 → 2026-08-21 | `GBp`             |
| `BTC-GBP` | 200  | 1,827      | 2021-08-23 → 2026-08-23 | `GBP`             |
| `TSLA`    | 200  | 1,255      | 2021-08-23 → 2026-08-21 | `USD`             |

## Foreign exchange

Prices are displayed in GBP, so non-sterling tickers need a daily rate. Yahoo's
`USDGBP=X` pair quotes **GBP per 1 USD** directly — 1,301 daily bars over five
years — so the stored rate is a plain multiplier with no reciprocal arithmetic.

The FX series starts a day earlier than the price series it converts
(2021-08-22 vs 2021-08-23), so every bar has a rate at or before its date.

FX does not quote on every calendar day — there are Fridays with no quote, and
crypto trades at weekends — so rates are forward-filled from the most recent
earlier date. This is exercised in practice, not theoretical.

Adding a ticker in a new currency requires `<CUR>GBP=X` to exist on Yahoo. The
collector derives the list of needed FX series from the enabled tickers'
currencies automatically.

## The pence problem

Yahoo reports LSE prices in **pence** (`GBp`), not pounds — Avacta came back as
`68.0`, meaning £0.68. Every ticker therefore carries a `scale` multiplier
applied at ingest:

| Ticker    | `currency` | `scale` |
| --------- | ---------- | ------- |
| `avct-l`  | GBP        | `0.01`  |
| `btc-gbp` | GBP        | `1`     |
| `tsla`    | USD        | `1`     |

`scale` applies to `open`/`high`/`low`/`close` only. **Volume is a share count
and must never be scaled** — there is a test for this.

The admin form warns when a symbol ends in `.L` and `scale` is still 1.

## Living with an unofficial endpoint

Yahoo's chart endpoint is undocumented and unsupported. Mitigations in place:

- **Adapter interface.** Nothing outside `src/providers/` knows the vendor's
  response shape. A replacement is one new file implementing `PriceProvider`,
  plus updating each ticker's `provider` and `provider_symbol`.
- **Browser User-Agent.** Yahoo rejects requests without one.
- **Bounded retries.** 429 and 5xx retry three times with exponential backoff;
  other 4xx fail immediately, since a 404 means a bad symbol, not a blip.
- **Sequential fetching.** Deliberately not parallel — three tickers per day is
  not worth a rate-limit ban.
- **Null closes dropped, never interpolated.** Holidays and halts come back as
  `null`; a fabricated price would be worse than a gap.
- **Same-day dedupe.** Intraday responses can return a settled bar and a live one
  for the same calendar day; the later wins.
- **Audit trail.** `collection_runs` records every attempt, so a silent failure
  shows up at `/api/health` instead of only in Worker logs.

## If Yahoo breaks

1. `/api/health` will show the last run as `failed` or `partial` with the error.
2. For crypto, switch the ticker's `provider` to `coingecko` and
   `provider_symbol` to the CoinGecko coin id (`bitcoin`). Accept the 365-day
   history limit for new data; existing stored bars are unaffected.
3. For equities, the shortest path is an Alpha Vantage adapter (`AVCT.LON`
   syntax) with the daily collection kept well inside its free request budget —
   feasible because collection is once a day, not intraday.
4. Stored history survives a provider change: bars are already normalised, so
   nothing needs re-fetching.
