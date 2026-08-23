-- Migration 0002: daily FX rates, so non-GBP prices can be shown in GBP using
-- the rate that applied on each bar's own date rather than one current rate.

CREATE TABLE fx_rates (
  -- The currency being converted FROM, e.g. 'USD'.
  quote TEXT NOT NULL,
  date  TEXT NOT NULL,
  -- GBP per 1 unit of `quote`. Multiply a `quote` amount by this to get GBP.
  rate  REAL NOT NULL,
  PRIMARY KEY (quote, date)
) WITHOUT ROWID;
