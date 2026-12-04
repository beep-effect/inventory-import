---
type: History
title: "The first local violations count"
description: "The read-only audit ran on the fresh import, a local development snapshot and, on 2026-12-04, staging's export: no rule has a row against it."
---

The [research report](../../../explorations/ideal-architecture/research/2026-12-03-local-violations.md) records the count and example for every rule on each local database. On 2026-12-04 staging's database was exported read-only with `wrangler d1 export --remote` (the ordinary tables by name, since D1 will not export a database with an FTS table), loaded into SQLite under `.scratch/` and counted: 444 rules at migration 0017, 0 rows against each. The export and the copy were deleted after the count; only counts are recorded. Production's count is step 11's, after Benjamin approves the one export.
