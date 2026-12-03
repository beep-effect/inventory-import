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
| 4 | Law `literal-case:check` with its tests and its mark, off `bun run check` until step 8 | agent | todo |
| 5 | Wave A: foundation; ui-system and review; the CLI's laws; the rest of the CLI | agent | done |
| 6 | Wave B: the stored and sent words (catalog contract, access, usage, kernel, drivers), with the D1 migration and the old words still read from Durable Object and browser storage; ontology, infra, client, `apps/model` | agent | todo |
| 7 | Wave C: catalog domain, catalog web; wave D: catalog host, `apps/inventory` | agent | todo |
| 8 | Law on in `bun run check` with no ledger; SF-6's example and the laws' advice in the new words; `bun run check` | agent | todo |
| 9 | Seen on screen: sign in and sign up; the messy sample through review to the result; Items | agent | todo |
| 10 | The trait against TR-5's pass bar, or the reason it was not run | agent | todo |
| 11 | Pull request opened, its body saying what was checked and what was not | agent | todo |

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

The UI lane's broader `check:changed` reached the worker's memory limit. A serial `check:changed` was
started on the merged source. The law named in SF-12 lands in step 8.
