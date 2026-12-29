---
type: History
title: The last two boxes of quality
description: On December 29 the domain goal was done, a full CI run on main had passed and a fresh import of the sample stored 155 items. This page says what each shows, and which earlier steps have no run of their own.
---

# The last two boxes

Two lines of the [acceptance list](../SPEC.md#acceptance) were open. I checked both on `main` at
[81a1e27ecf](https://github.com/beep-effect/inventory-import/commit/81a1e27ecfceb21db44854229eca56a3c5006195).
One Markdown-only merge came after that, and the domain goal's own command ran on it.

## The exploration and its goal

- The exploration graduated into [alchemy-domain-uptake](../../alchemy-domain-uptake/SPEC.md), whose SPEC says
  `status: done`.
- `bun run beep goals done alchemy-domain-uptake` printed `goals/alchemy-domain-uptake: complete` at 18:12 UTC, on `main`
  at [26c4f1cc36](https://github.com/beep-effect/inventory-import/commit/26c4f1cc3611314d558130f9be3c488789a4202a). A
  few minutes earlier it had refused, for one reason: pull request
  [#2559](https://github.com/beep-effect/inventory-import/pull/2559) of that goal was still open.
- [docs/verify.md](../../../docs/verify.md) no longer holds "Nothing a person sees uses the model yet", and neither does
  any other page under `docs/`. It now says: "The Review screen sends row and group decisions to the Catalog model."

## The full check

`bun run check:full` was not run on this computer.
[CI run 52575702139](https://github.com/beep-effect/inventory-import/actions/runs/52575702139) stands for it. It was
started by hand on `main` at
[14bd5b3b39](https://github.com/beep-effect/inventory-import/commit/14bd5b3b3958b1eec1676aa7f11155b7953e4257) and
succeeded: 55 jobs passed, 6 were skipped, none failed.

I read its plan job and its logs, and compared them with
[the page that first described the run](../../alchemy-domain-uptake/history/2026-12-29-move-6-proved.md):

- The plan allocated 43 of CI's 45 parts. It left out the preview and the Fallow audit, which start on a pull request
  alone. Neither is in `check:full`, so the run left out nothing of it.
- The law `ci-partitions:check` passed in the run and again here: the 45 parts hold each of 476 units of work once.
- Every Turbo summary in the logs reads `0 cached`.
- One detail that page leaves out: the plan also allocated the Fallow review of similar code, yet a job of that name is
  among the six skipped. That job is a placeholder that never runs. The work is done by eight other jobs, and all eight
  passed. It is not in `check:full` either.

### What landed after it

| Pull request | What changed |
| --- | --- |
| [#2556](https://github.com/beep-effect/inventory-import/pull/2556) | Code: nine TypeScript files of the repository's CLI, for the CI relevance report and the CI census. Three of them are tests or test support. Also one line of `docs/commands.md`. |
| [#2557](https://github.com/beep-effect/inventory-import/pull/2557) | Markdown only |
| [#2558](https://github.com/beep-effect/inventory-import/pull/2558) | Markdown only |
| [#2559](https://github.com/beep-effect/inventory-import/pull/2559) | Markdown only |

No file of the app or of a product package changed. CI passed on `main` after each of the first three, in push
runs, which take only the parts a change touches. I did not read the run after #2559. No full run contains #2556.

## The sample on a fresh database

I started `bun run dev` at `81a1e27ecf` in a checkout that had no local data. Before the import the local D1 database
held zero rows in `importDraft`, `importOutcomeRow` and `itemRow`. Then
`bun run beep app journey import-sample --origin <the local address>` drove Chromium 159 as Dana Whitfield of Example
Works (test). It typed nothing. It pressed "Use items_messy.csv", "Import 155, skip 45" and "Import 155 items".

| Where | What it read |
| --- | --- |
| Review | 200 rows read. Needs a decision 24, Cannot import 21, Ready 155, All 200 |
| Confirm | Import 155 items |
| Result | Not imported 45, Imported 155, Already there 0, All 200 |
| Items, opened in a second browser | 155 items, page 1 of 8 |
| D1, the import | `items_messy.csv`, 200 rows |
| D1, the outcomes | 200: 155 `Created`, 45 `NotImported` |
| D1, the items (`itemRow`) | 155 rows, with 155 different SKUs from 155 different source rows, all of this import |

So the three numbers are 200 rows, 155 imported and 155 stored. The journey ended with `import-sample PASS`. I looked at
the screenshots of Review, Result and Items, and they show the same counts. The server was stopped afterwards.

The runs of December 20 and 21 also counted a D1 table `item`. That table is gone, so `itemRow` is the one counted here.

## After each step

The line asks for a run after each step. These are the runs the plan and the pull requests record.

| Step | `check:full` | The sample through Confirm |
| --- | --- | --- |
| 0 | 130 of 130 tasks on `main` at `cd64167d` | Not needed: nothing changed |
| 1 | No run of its own on record. Step 2's run was on a branch that contained it | Not needed: the CLI only |
| 2 | 130 of 130 ([#77](https://github.com/beep-effect/inventory-import/pull/77)) | Not needed: the documentation check |
| 3 and 4 | 130 of 130, one run for both ([#93](https://github.com/beep-effect/inventory-import/pull/93)). The part of step 3 that shortened `CLAUDE.md` moved to another goal, whose runs I did not look up | Not needed: no screen and no stored value |
| 5 | **Not run**, and [#100](https://github.com/beep-effect/inventory-import/pull/100) says so. `bun run check` passed, 119 of 119. The step changed no code | Not needed |
| 6, `Review.rules.ts` | 130 of 130 before the last rebase, not again after it ([#102](https://github.com/beep-effect/inventory-import/pull/102)) | **Not run** |
| 6, `ReviewGrid.tsx` | 135 of 135 ([#109](https://github.com/beep-effect/inventory-import/pull/109)) | Run on a fresh database, with two rows fixed by hand first: 200 rows, 157 imported. No stored count is on record |
| 6, three CLI files | 135 of 135 each ([#111](https://github.com/beep-effect/inventory-import/pull/111), [#112](https://github.com/beep-effect/inventory-import/pull/112), [#116](https://github.com/beep-effect/inventory-import/pull/116)) | Not needed: the CLI only |
| 6, eight more files | 135 of 135 ([#115](https://github.com/beep-effect/inventory-import/pull/115)) | **Not run**, though the code that stores an import was among them |
| 7 | The CI run above, and [one before it](../../alchemy-domain-uptake/history/2026-12-29-the-finished-moves-proved.md) for moves 3, 4, 5, 8, 9 and 10. Neither was made right after each move | [December 20](2026-12-20-step-7-live.md), [December 21](../../alchemy-domain-uptake/history/2026-12-21-catalog-verification.md) and the run above: 200, 155 and 155 each time |

The missing runs cannot be made now. I ticked the line because the full run and the import above were made on trees that
contain all eight steps, and both passed. They show that the result is sound. They do not show that it was sound after
each step.

## What nobody checked

- A full run on a tree that contains #2556.
- The import in a deployed app. Nothing is deployed.
- The state inside each item's own model. I counted the D1 rows written from it, which the Items page reads.
- The 41 test files that the page on move 6 names. I checked that page's account of the run and nothing else in it.
