-- Seed the tracked ticker list. Idempotent: safe to re-run after a migration.
-- Mirrors SEED_TICKERS in src/shared/tickers.ts.

INSERT INTO tickers (id, label, provider, provider_symbol, currency, market, scale, enabled)
VALUES
  ('btc-gbp', 'Bitcoin',       'yahoo', 'BTC-GBP', 'GBP', 'crypto', 1.0,  1),
  ('avct-l',  'Avacta Group',  'yahoo', 'AVCT.L',  'GBP', 'equity', 0.01, 1),
  ('tsla',    'Tesla',         'yahoo', 'TSLA',    'USD', 'equity', 1.0,  1),
  ('xrp-gbp', 'XRP',           'yahoo', 'XRP-GBP', 'GBP', 'crypto', 1.0,  1),
  ('amzn',    'Amazon',        'yahoo', 'AMZN',    'USD', 'equity', 1.0,  1),
  ('nvda',    'NVIDIA',        'yahoo', 'NVDA',    'USD', 'equity', 1.0,  1),
  ('net',     'Cloudflare',    'yahoo', 'NET',     'USD', 'equity', 1.0,  1),
  ('spcx',    'SpaceX',        'yahoo', 'SPCX',    'USD', 'equity', 1.0,  1),
  ('ant',     'Anthropic',     'yahoo', 'ANT',     'USD', 'equity', 1.0,  1)
ON CONFLICT (id) DO UPDATE SET
  label           = excluded.label,
  provider        = excluded.provider,
  provider_symbol = excluded.provider_symbol,
  currency        = excluded.currency,
  market          = excluded.market,
  scale           = excluded.scale;
