---
type: Decision
title: "Production's export: run it"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - Run the export
  - Read table list first
  - Hold step 11
recommended: Run the export
answer: Run the export
decides: goals/drizzle#11
---

I chose; the agent recommended the same.

I approved one read-only `wrangler d1 export --remote` of production's database
(`inventory-Database-prod-w6g3njbst3xfqj7u`). It runs through the local Alchemy profile `inventory-production` and
names the 35 ordinary tables. The approval covers that one export only. The export is loaded into a local SQLite
file and counted, its counts and rowids are recorded, and the files are deleted.
