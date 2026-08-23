# Documentation

Persistent context for this repository. Maintained so that a new session — human
or agent — can pick up without re-deriving anything.

Read in this order:

| Document                                 | What it holds                                                     |
| ---------------------------------------- | ----------------------------------------------------------------- |
| [repo-map.md](./repo-map.md)             | Pre-computed file-by-file map, tooling, commands. **Start here.** |
| [architecture.md](./architecture.md)     | How collection, storage and rendering fit together                |
| [decisions.md](./decisions.md)           | ADRs — every real choice and why, including rejected options      |
| [data-providers.md](./data-providers.md) | Provider comparison, the Yahoo risk, migration path               |
| [operations.md](./operations.md)         | Cloudflare setup, secrets, deploys, backfill, runbooks            |
| [open-questions.md](./open-questions.md) | Unresolved questions and known gaps                               |
| [sessions/](./sessions/)                 | Chronological log of what each session did                        |

## Maintenance rules

- A choice with a rejected alternative goes in `decisions.md` as a new ADR.
  Never edit a past ADR's decision; supersede it with a new one.
- Every working session appends a file to `sessions/`. Do not rewrite history —
  append.
- When something in `repo-map.md` stops being true, fix it in the same commit
  that made it untrue.
- Anything learned the hard way (an API quirk, a version incompatibility) goes in
  `AGENTS.md` under "Gotchas", not just in a session log.
