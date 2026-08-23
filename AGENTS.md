# AGENTS.md

Technical context for agents working in this repository. Read this plus
[`docs/repo-map.md`](./docs/repo-map.md) before exploring — between them they
cover the structure, tooling and conventions, so you should not need a discovery
pass.

`CLAUDE.md` is a symlink to this file.

## What this is

A personal price tracker: a daily cron collects closing prices for a chosen list
of tickers into Cloudflare D1, and a Nuxt 4 app on Cloudflare Workers renders
historical charts with selectable timeframes.

## Hard constraints

- **Node 26** (`.nvmrc`). Nuxt 4.5 requires `^22.19 || ^24.11 || >=26`.
- **All source lives under `src/`.** `srcDir` is `src/app`, `serverDir` is
  `src/server`, `dir.public` is `src/public` — all set explicitly in
  `nuxt.config.ts`. Tests live in `src/tests/`. The only top-level directories
  are `src/`, `scripts/` (standalone operational scripts) and `docs/`;
  everything else at the root is configuration. Do not add source outside
  `src/`.
- **TypeScript is pinned to 6.x, not 7.** `vue-tsc` 3.3.x cannot run against
  TypeScript 7 — TS7's native package dropped the `./lib/tsc` export that
  vue-tsc requires. Upgrading TypeScript will break `pnpm typecheck`. See
  ADR-004 in [`docs/decisions.md`](./docs/decisions.md).
- **`worker-configuration.d.ts` is generated, not committed.** Run
  `pnpm wrangler types` after changing `wrangler.jsonc`, and before typechecking
  in a fresh clone. It supplies `D1Database`, `cloudflare:workers` and `Env`.
- **The cron expression is defined twice** — `triggers.crons` in
  `wrangler.jsonc` and `nitro.scheduledTasks` in `nuxt.config.ts`. They must
  match or the task will not fire.

## Toolchain

| Job       | Tool                   | Command          |
| --------- | ---------------------- | ---------------- |
| Lint      | oxlint                 | `pnpm lint`      |
| Format    | Prettier               | `pnpm format`    |
| Typecheck | vue-tsc + TypeScript 6 | `pnpm typecheck` |
| Test      | Vitest                 | `pnpm test`      |
| Bundle    | Vite 8 (Rolldown/oxc)  | `pnpm build`     |
| Deploy    | Wrangler               | `pnpm deploy`    |

`pnpm check` runs lint + format check + typecheck.

Vite 8 ships Rolldown (oxc) natively — do **not** add the `rolldown-vite`
package, which is only a Vite 7→8 migration shim and is deprecated.

`no-await-in-loop` is disabled in `.oxlintrc.json` on purpose: sequential awaits
are correct throughout (retry backoff, provider rate limiting, chunked D1
batches). Do not "fix" them with `Promise.all`.

## Conventions

- **Two different normalisations, easy to confuse.** `scale` is a **unit**
  conversion within one currency, applied at **ingest** — LSE symbols quote
  pence, so `AVCT.L` carries `scale: 0.01`. FX is a **currency** conversion,
  applied at **read** via the `fx_rates` table using each bar's own date.
  Neither is ever applied to volume, which is a unit count.
- **Everything is displayed in GBP to two decimal places.** `formatPrice` and
  `formatAxisValue` take a value only — there is no currency argument. Tickers
  keep their source currency in the database; the API converts on the way out
  and reports `displayCurrency`.
- Dates are UTC calendar days as `YYYY-MM-DD`. Use `toIsoDay`, never local time.
- `prices` has a composite primary key `(ticker_id, date)`, so every write is an
  upsert and collection is idempotent. Re-running a day is always safe.
- Provider adapters must not leak vendor shapes past `src/providers/`. Add a new
  source by implementing `PriceProvider` and registering it in
  `src/providers/index.ts`.
- One chart, one series, one price axis. Never plot two tickers on shared axes —
  BTC (~~£57,000) and Avacta (~~£0.68) have no common scale.
- Admin routes must call `requireAdmin(event)` as their first statement. It
  fails closed: missing configuration returns 503, not open access; anonymous
  callers get 401. Hiding UI is convenience — the route guard is the control.
- Auth is Google OAuth restricted to one address, held in `NUXT_ALLOWED_EMAIL`.
  **Never hardcode the permitted address** — this repository is public.
  `getAdminSession` is named to avoid colliding with h3's auto-imported
  `getSession`.
- Frontend text is English-only here; this is a personal project, not a CMAC
  repo, so the multi-locale rule from the global instructions does not apply.

## Gotchas discovered the hard way

- `pnpm dev` has **no D1 binding**. Anything data-related must run under
  `pnpm preview` (`wrangler dev`).
- Yahoo rejects requests without a browser-like `User-Agent`.
- Yahoo pads non-trading days with `null` closes; those rows are dropped, never
  interpolated.
- Intraday responses can return two bars for one calendar day. The adapter keeps
  the later one.
- pnpm build allowlists and overrides live in `pnpm-workspace.yaml`, not
  `package.json`, on pnpm 10+.

## Git workflow

This is a **personal** repository — `dankennedy/stock`, not a CMACGroup one. The
default branch is `main`, not `develop`, and the CMAC multi-locale and
develop-targeting rules do not apply here.

`main` is protected: changes go via a pull request, and the `check` job must pass
before merging. Branches must be up to date with `main`. No approvals are
required, so you can self-merge. Repository admins can bypass the PR
requirement, but prefer not to.

**Pushing needs the personal SSH key.** The global `~/.ssh/config` pins
`github.com` to the work key (`id_ed25519_dankennedycmac`), which has no access
here. This repository therefore sets a local override:

```
git config core.sshCommand "ssh -F /dev/null -i ~/.ssh/id_ed25519 -o IdentitiesOnly=yes"
```

`-F /dev/null` is load-bearing: without it, ssh still offers the work key from
the global config and GitHub authenticates as the wrong account. If a push fails
with _"Permission to dankennedy/stock.git denied to dankennedycmac"_, this
setting has been lost — re-apply it.

Note also that the `gh` CLI's active account is separate from SSH: this machine
has both `dankennedycmac` and `dankennedy` logged in. Use
`gh auth switch -u dankennedy` for anything touching this repo. The personal
OAuth token lacks the `workflow` scope, so workflow files cannot be pushed over
HTTPS — another reason pushes go over SSH.

## Before you finish

1. `pnpm check && pnpm test && pnpm build`
2. Update [`docs/decisions.md`](./docs/decisions.md) if you made a real choice.
3. Append a session entry under [`docs/sessions/`](./docs/sessions/) — see the
   README there for the required shape. This is how the next session picks up.
