---
type: History
title: Moves 3, 4, 5, 8, 9 and 10 proved by one full run
description: On December 29 a full CI run on main passed every check and every test that 125 items name. Six moves and the five open layers of move 3 are done. Move 6 is not.
---

# Moves 3, 4, 5, 8, 9 and 10 proved by one full run

All 125 items of these six moves had a status before this page: 120 `done` and 5 `closed`. What was missing was the
result of `bun run check` and `bun run check:full` for each move. One CI run supplies it for all six.

**That run was made after the moves, on a tree that contains them all.** It does not show that the checks passed right
after each move, and this page does not say they did.

## The run

[CI run 52515973715](https://github.com/beep-effect/inventory-import/actions/runs/52515973715), started by hand on
`main` at [fbfa23dbde](https://github.com/beep-effect/inventory-import/commit/fbfa23dbde635fd6d86fe0ccc2ae46ef0806b0ff)
on December 29, 12:00 to 12:17 UTC. It succeeded.

It covers all of `check:full`, and so all of `check`, for these reasons:

- The full tier holds every task and law of the everyday one
  ([CheckTier.schema.ts](../../../packages/tooling/tool/cli/src/commands/Check/CheckTier.schema.ts)).
- The law `ci-partitions:check` holds that CI's parts contain each task of the full tier and each law exactly once. It
  passed in this run: 45 parts, 472 units of work.
- A run started by hand takes every part, and its plan said so. A pull request's run takes only the parts its change
  touches, and so does a push to `main`. A nightly run takes every part too.
- Every job ran with `--force`, and each Turbo summary in the logs reads `0 cached`.

The skipped jobs are not part of `check:full`: the Fallow audit, the Fallow review of similar code, the preview, the
rehearsal of a red night and the notice of an unfinished weekly report.

## The moves

"Tests" counts the different test files the [audit list](../PLAN.md#inventory-audit-on-december-25) names for the
move's items. Each has a passed line in the run's logs, and none reports a skipped case. The files overlap between
moves: together they are 149. The last change is the latest commit before the run to one of those files. Every one is
contained in `fbfa23dbde`.

| Move | Items | Tests | Last change, and the pull request that landed it | Run and commit |
| --- | --- | --- | --- | --- |
| 3 | 72: 70 done, 2 closed (catalog-26, catalog-27) | 88 | `ebf1c90908`, web-14's early request, #2505 | 52515973715 on `fbfa23dbde` |
| 4 | 12 done | 18 | `d139064130`, the old import tables dropped, #2474 | the same |
| 5 | 20 done | 26 | `21aede9863`, web-35's history lines, #2505 | the same |
| 8 | 9: 7 done, 2 closed (access-26, catalog-47) | 18 | `4ff9912a77`, the stack's declarations, #2504 | the same |
| 9 | 10: 9 done, 1 closed (usage-11) | 16 | `4ff9912a77`, the same | the same |
| 10 | 2 done | 8 | `4ff9912a77`, the same | the same |

These moves share packages with later work, so a move's own source has no last commit that is plainly its own. The
result does not need one: the run's tree holds the goal's latest commit that is not Markdown, `b0d1a36ab9`.

Between the run and `a8f2dddacb`, where I read `main`, no source file of the app or of a product package changed. What
changed is the repository's CLI, workflows and records, five test files or helpers and one test dependency. One of
them is evidence here: [Stack.slow.test.ts](../../../apps/inventory/test/stack/Stack.slow.test.ts) got a file walk that
tolerates a file that vanishes ([#2517](https://github.com/beep-effect/inventory-import/pull/2517)). The app's slow
tests passed with it on `main` in [run 52527747982](https://github.com/beep-effect/inventory-import/actions/runs/52527747982),
which was a push and not a full run.

## Move 3's layers

| Layer | Items | Result |
| --- | --- | --- |
| 1 | catalog-07, 08, 09, 10, 12, 13, 15, 18, 22, 23, 28, 29, access-05, host-15, host-23, tests-17, tests-18, web-18 | all done |
| 2 | host-16, catalog-05, 16, 17, 19, 20, 21, 24, 25, host-18, 21, 22, tests-19, 22, 23, 24, 25 | all done |
| 3 | host-14, host-17, host-20, tests-20 | all done, on local Workers |
| 4 | web-09 to 15, web-19, 20, 21, 23 to 28, catalog-03, tests-26 | all done |
| 5 | catalog-06, catalog-30, host-19, tests-15, tests-16 | all done |

Their tests are among move 3's 88 files. Notes further down the plan that still say `doing` for some of these items
are older than the audit list, which replaces them.

## Items that once asked for something deployed

The [December 29 decision](../../../explorations/alchemy-domain/decisions/2026-12-29-the-uptake-needs-nothing-deployed.md)
removed every such requirement. These items stand on the local proof beside them.

| Item | Local proof | Never tried |
| --- | --- | --- |
| host-14, host-17, tests-20, tests-21 | The stack test runs both Workers under `alchemy dev` | — |
| host-20 | A replay at the next version equals a fresh build, on D1 | Durable Objects, and a deploy that raises a version |
| catalog-43, host-25 | A model without the history records events, then the history fills from them | The same on a deployed stage |
| catalog-18, catalog-40 | Each step of the writer and of the suggestion pass is run twice and writes once | The same on a deployed stage |
| web-14 | [Timed on the built app](2026-12-29-the-early-view-request-timed.md) | A real slow network |
| web-35 | [Seen on the local app](2026-12-29-the-history-lines-seen-on-screen.md) | — |
| host-32, web-41 | The stage plan's tests, the form's tests and [the local screen](2026-12-21-discord-screen.md) | A sign-in through Discord itself |
| host-33 | Two tests that fail without the declarations, and [the comment on #2163](2026-12-21-preview-readback.md) | — |
| host-34, ops-10 | A push, a fresh clone and a redelivery on local providers | A hosted mirror or a hosted write |
| access-25, catalog-45 | The notices' stories and the sender's tests, on scripted replies | A mail that was really sent |
| ops-09 | The analytics driver's tests, on scripted replies | Cloudflare's own answer |

## How it was checked

- For each `done` item I read what the inventory says fails without it, and compared that with the evidence line and
  the titles of the tests it names. None lacked a named check, and I found no behaviour missing.
- Every named file exists on `main`, and so does every quoted test title. catalog-37 quotes the output of a recorded
  Verify run instead of a title.
- I read test bodies only in part, for host-20, host-23, host-25, catalog-18, catalog-43 and the confirm's result. For
  the rest I relied on titles and on the readings the audit list records.
- I broke no code to watch a test fail, ran no suite and looked at no screen.
- Two limits the plan already states remain: web-26's new counts were not seen on screen, and web-32's take-back is
  covered on the memory host only.

## Earlier notes

The plan's status cells linked these pages before they linked this one.

- Move 3: [moves 3 to 10 resumed](2026-12-15-moves-3-to-10-resumed.md). Its layer 1:
  [status notes](2026-11-29-status-notes.md). Layers 2 and 3: [read again](2026-12-04-move-3-reaudit.md). Layer 5:
  [catalog-06b](2026-12-05-catalog-06b-the-store-decide-goes.md).
- Move 4: [live](2026-12-20-move-4-live.md).
- Move 5: [close](2026-12-15-move-5-close.md).
- Move 9: [merged work](2026-12-20-move-9-merged-work.md).

## What is left before the goal is complete

- **access-08 and access-22**, both in move 6. The first acceptance box waits for them alone.
- **A full run after move 6's last code change.** The second box says "after each move", which includes move 6, so it
  stays open. `gh workflow run ci.yml --ref main` starts one, and the next nightly run on `main` counts as well.
- Then move 6's row and the spec's own status.
