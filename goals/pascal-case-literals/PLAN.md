---
type: Plan
title: PascalCase literals, plan
description: The order of the PascalCase-literals work, from the decisions and the census to the law, a sweep in waves by package, the stored words' migration, and the close.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the objective and the acceptance. One pull request carries every step, from branch
`refactor/pascal-case-literals`. Each lane works in a worktree of its own under `.claude/worktrees/` and commits there;
the orchestrator merges the lanes of a wave into the branch before the next wave starts.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | This packet; the trait `literals-are-pascal-case`, its TR-3 row and SF-12 | agent | done |
| 2 | Decisions: stored words renamed, acronyms as one word, a law and a trait, names, documents and addresses kept | Benjamin | done |
| 3 | Census of every member, by where its word goes ([history](history/2026-12-03-census.md)) | agent | done |
| 4 | Law `literal-case:check` with its tests and its mark, off `bun run check` until step 8 | agent | done |
| 5 | Wave A: foundation; ui-system and review; the CLI's laws; the rest of the CLI | agent | done |
| 6 | Wave B: the stored and sent words (catalog contract, access, usage, kernel, drivers), with the D1 migration and the old words still read from Durable Object and browser storage; ontology, infra, client, `apps/model` | agent | done |
| 7 | Wave C: catalog domain, catalog web; wave D: catalog host, `apps/inventory` | agent | done |
| 8 | Law on in `bun run check` with no ledger; SF-6's example and the laws' advice in the new words; `bun run check` | agent | done |
| 9 | Seen on screen: sign in and sign up; the messy sample through review to the result; Items | agent | done |
| 10 | The trait against TR-5's pass bar, or the reason it was not run | agent | done |
| 11 | Pull request opened, its body saying what was checked and what was not | agent | done |

Not steps, and Benjamin's: merging the pull request, and the deploy that runs the migration on staging and
production.

## What each lane is told

- Rename every member it owns to PascalCase, an acronym as one word, and every place that reads it, in any package:
  match keys, `Enum` and `is` reads, `Encoded` mirrors (`laws encoded --write`), tests, fixtures, snapshots, SQL.
- Keep and mark (`// literal-case: <why>`) a third party's word, a word typed on a command line, a member that mirrors
  a name, a word written by hand in our Markdown or `package.json`, and a word in an address.
- A word printed or shown as it was gets a words map with the same text, so nothing a person reads changes.
- Type-check and test the packages it touched; commit with `check:changed` passing or say why not.

## Wave A proof

The four rename lanes merged at `070af6ebc`. `bun install` left the lockfile unchanged. All 21 touched
packages passed their `check` commands, and their `test` commands ran on the worker. Four tests reached
worker time or processor budgets. On a fresh workstation checkout of the same commit, the complete
`WaitedRows.property`, `Draft.state`, `Startup` and `SchemaIdiomsCommand` files passed, including the
full property runs. The inventory app passed all 250 tests.

The UI lane's broader `check:changed` reached the worker's memory limit. The serial retry stopped when the integration checkout advanced. The law named in SF-12 lands in step 8.

## Browser comparison on main

On `1fc6ed0e7`, a fresh local database and a new browser session, I chose **Use items_messy.csv**, opened Match
and read “15 of 15 fields matched”. I chose **Review 200 rows**. Review showed 20 values fixed, Needs a decision 24,
Cannot import 21 and Ready 155. The import button read **Import 155, skip 45**. The confirmation showed 17 fixed by
a rule and 138 unchanged from the file. I chose **Import 155 items**. Result showed **Not imported 45**, **Imported
155**, **Already there 0** and **All 200**. Items listed 155 items. AAT-7076 was `components`, ABA-6174 was
`supplies`, ADK-2379 was `raw-materials`, AME-7813 was `packaging` and BLM-7910 was `finished-goods`.
These are the comparison values for step 9.

## Trait check

Two calls to the configured traits MCP server’s `check_traits`, with the approved trait and the sources at
`1fc6ed0e7`, checked eight single-chunk files before their rename. Both runs flagged all eight, with no
inconclusives. Reading each declaration confirmed all eight findings. The old members included `sign-in` in
ShownForm, `sign-in-as` in AuthStep, `ready` in ReviewOutcome, `idle` in ConfirmPhase, `fit` in ColumnSize,
`rail` in ListMode, `read` in ActivityStep and `wide` in Layout. The runs agreed on 8 of 8 chunks. This meets
TR-5’s bars for known breaches, wrong findings and repeatability on this sample.

## Stored-value checks

Migration 0016 ran on an empty local D1 and on one holding the old vocabulary through migration 0015. The
populated case checked the rows and their relationships, foreign keys, full-text search and a second migration
run. Drizzle's read-only check compared the 559 entries in the new snapshot with the declarations and the
migrated database. In the app's workerd tests, all 23 cases across Imports, ConfirmPlanStore, ImportBatchStore
and Tenancy passed, including the messy sample and its import history. The in-memory store also accepts the
existing category filter values used in bookmarks.


## Browser comparison on the branch

On a fresh database migrated through 0016, I switched from Sign in to Create an account and back, then chose the
local Dana Whitfield account. I typed nothing. I chose **Use items_messy.csv**, opened Match, read “15 of 15 fields
matched” and chose **Review 200 rows**. Review showed 20 fixed values, 24 needing a decision, 21 that could not
import and 155 ready. **Import 155, skip 45** showed 17 fixed by a rule and 138 unchanged. I chose **Import 155
items**. The development Durable Object timed out while the import ran. Reloading and signing in again recovered
the result. Result showed 45 not imported, 155 imported, 0 already there and 200 total. Items showed 155 items
and the same five SKU and category pairs recorded on main above. Screenshots of both forms, Match, Review,
confirmation, Result and Items are in `.scratch/shots/`.

## Verification outside the acceptance commands

All 509 mutation specifications applied to their intended source and parsed. The 49 patch selectors matched.
The unmodified undo proof passed its 342 paths. In two selected undo mutations the real stories detected the fault,
and the prover reported the expected rules as unproved. Their recorded trials expect a stronger counterexample.
The same two weaker reports reproduced on unmodified main at `1fc6ed0e7` with the same Alchemy version.

The separate catalog web fold run passed its 13 core tests. Each of three seeded properties completed 16 of
25 runs before its ten-minute worker timeout. The full fold sample remains unverified.


## Closing note

[Pull request 952](https://github.com/beep-effect/inventory-import/pull/952) contains the migration and the
code that reads its new vocabulary. On its opening commit `2a52a058a`, `bun run check` passed all 286 tasks
and `bun run test` passed all 131 tasks at the full property counts. The inventory slow suite passed all 232
cases in 51 files. The catalog and usage verifiers passed with their original proof and reachability requirements.
The PR body records the checks outside those commands that timed out or returned weaker mutation reports.
Benjamin owns the merge and the staging and production release.
