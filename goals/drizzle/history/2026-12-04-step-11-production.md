---
type: History
title: "Step 11: production's count"
description: "Production's D1 was exported once, read-only, after Benjamin approved that one export, and counted against every proposed table check: no rule has a row against it."
---

# Step 11, 2026-12-04: production's count

## How production was reached

- Production is on its own Cloudflare account, not the one previews and staging use, and no 1Password item holds a
  token for it. Benjamin's word was "use op-human and do it yourself". The local Alchemy profile
  `inventory-production` holds that account's OAuth login, with the `d1.read` scope.
- The profile's account matches the GitHub `production` environment's account ID, compared without printing either.
- `alchemy profile show --profile inventory-production` refreshed the login through Alchemy's own code, which
  saves it back into the profile. The token reached `wrangler` only in its process environment and was never
  printed or written.
- `alchemy state ls` could not read the state store: it is at v9 and this Alchemy wants v10. Upgrading it is a
  write to production, so it was not run.
- `wrangler d1 list` named the database: `inventory-Database-prod-w6g3njbst3xfqj7u`.

## The count

- Benjamin approved the one export by dialog
  ([decision](../decisions/2026-12-04-production-export-ok.md)). It was the command sent beforehand: one
  `wrangler d1 export --remote` of the 35 ordinary tables, the same ones as staging. D1 will not export a database
  that holds an FTS5 table, so `itemSearch` was left out.
- Production's ledger reads 8 migrations, the last `0008_item_checks.sql`. `bun run beep app db violations` reads
  only the current schema, so it refused the raw copy (`no such column: activity.reference`).
- As step 10 did with the previous local data, migrations 0009 to 0017 ran on a second local copy.
  - The copy was first given an empty `itemSearch` table and its three triggers. Migration 0016 drops and
    re-creates them.
  - Every migration applied without an error.
- **444 rules, 0 rows against any of them.** Production holds 155 items, one draft, one batch, one organization,
  one member and one user.
- The export, both copies and the report were deleted. Only counts are recorded, in the
  [research report](../../../explorations/ideal-architecture/research/2026-12-03-local-violations.md).

## For step 12

- No rule has a row against it on production, staging or the two local databases. No per-rule question is left
  for Benjamin.
- Production is at 0008. Each of step 12's rebuild migrations reaches it only in a release he cuts, after the
  migrations 0009 to 0017 that this count ran on a copy.
