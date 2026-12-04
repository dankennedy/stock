# Session log

One file per working session, named `YYYY-MM-DD-session-NN.md`. Append; never
rewrite an earlier entry.

The point is that the next session can resume without re-deriving anything, so
record **state and reasoning**, not a diff — git already has the diff.

## Required shape

```markdown
# YYYY-MM-DD — Session NN

**Goal:** one line.
**Outcome:** shipped / partial / blocked.

## What changed

Bullets, with file paths.

## Decisions

New or changed decisions, cross-referenced to docs/decisions.md ADR numbers.

## Verified

What was actually run and observed — commands, results, screenshots. Distinguish
"tested" from "assumed".

## Left undone

Anything incomplete, and why.

## Next session should

Concrete starting points.
```

## Index

| Date       | Session                          | Outcome                              | Summary                                                              |
| ---------- | -------------------------------- | ------------------------------------ | -------------------------------------------------------------------- |
| 2026-08-23 | [01](./2026-08-23-session-01.md) | shipped (deploy pending credentials) | Initial build: Nuxt 4 + D1 + Workers, three tickers, 5y history      |
| 2026-08-23 | [02](./2026-08-23-session-02.md) | shipped                              | Flattened top level to src/scripts/docs; deployed live to Cloudflare |
| 2026-08-23 | [03](./2026-08-23-session-03.md) | shipped                              | GBP display everywhere; Google sign-in for /admin                    |
| 2026-12-04 | [04](./2026-12-04-session-04.md) | shipped                              | Added XRP, Amazon, NVIDIA, Cloudflare, SpaceX with backfill          |
| 2026-12-04 | [05](./2026-12-04-session-05.md) | shipped                              | Removed admin page and Google sign-in; tickers managed in code       |
| 2026-12-04 | [06](./2026-12-04-session-06.md) | shipped                              | Deploy pipeline applies the ticker seed automatically                |
| 2026-12-04 | [07](./2026-12-04-session-07.md) | shipped                              | Deploy pipeline backfills history for new tickers                    |
| 2026-12-04 | [08](./2026-12-04-session-08.md) | shipped                              | Dependency updates (pnpm 12, Vitest 5, Actions majors); TS stays 6   |
| 2026-12-04 | [09](./2026-12-04-session-09.md) | shipped                              | Added Anthropic (ANT)                                                |
