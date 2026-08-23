-- Migration 0001: tickers, daily prices and collection audit log.
-- Applied with `pnpm db:migrate:local` / `pnpm db:migrate:remote`.

CREATE TABLE tickers (
  id              TEXT    PRIMARY KEY,
  label           TEXT    NOT NULL,
  provider        TEXT    NOT NULL CHECK (provider IN ('yahoo', 'coingecko')),
  provider_symbol TEXT    NOT NULL,
  currency        TEXT    NOT NULL,
  market          TEXT    NOT NULL CHECK (market IN ('equity', 'crypto')),
  -- Multiplier applied to raw provider values before storage (GBX -> GBP = 0.01).
  scale           REAL    NOT NULL DEFAULT 1,
  enabled         INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- One row per ticker per UTC calendar day. The composite primary key makes
-- collection idempotent: re-running a day upserts rather than duplicating.
CREATE TABLE prices (
  ticker_id TEXT NOT NULL REFERENCES tickers(id) ON DELETE CASCADE,
  date      TEXT NOT NULL,
  open      REAL,
  high      REAL,
  low       REAL,
  close     REAL NOT NULL,
  volume    REAL,
  PRIMARY KEY (ticker_id, date)
) WITHOUT ROWID;

-- Range queries are always "one ticker, dates after X", which the primary key
-- already serves. This index supports cross-ticker queries for a single day.
CREATE INDEX prices_date_idx ON prices (date);

-- Audit trail for the daily cron, so a silent collection failure is visible
-- from the UI instead of only in Worker logs.
CREATE TABLE collection_runs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at   TEXT    NOT NULL,
  finished_at  TEXT,
  trigger      TEXT    NOT NULL CHECK (trigger IN ('cron', 'manual', 'backfill')),
  status       TEXT    NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed')),
  rows_written INTEGER NOT NULL DEFAULT 0,
  detail       TEXT
);

CREATE INDEX collection_runs_started_idx ON collection_runs (started_at DESC);
