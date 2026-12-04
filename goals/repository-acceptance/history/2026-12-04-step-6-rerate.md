---
type: History
title: "Re-rate at 3e50fcd05"
description: The five measures scored against main at 3e50fcd05 and its hosted CI, with the evidence for each and what keeps the goal open.
---

# Re-rate, 2026-12-04

## The revision and its gate

The candidate is `3e50fcd05c02a49773f03c369eb966dd77239716`, the merge of
[#1095](https://github.com/beep-effect/inventory-import/pull/1095). It is the newest main merge whose CI push run
passed every job: [run 47415447181](https://github.com/beep-effect/inventory-import/actions/runs/47415447181), all 15
jobs `success`. The two later merges, `ae49b8449` (#1096) and `5ff6c87b3` (#1098), were still running when this
note was written.

This lane departs from the plan by not running `bun run check:full` on the workstation. Under Benjamin's standing rule
(2026-11-29), hosted CI is the full-check gate. On a push to main, CI passes `--force` to turbo, so it replays nothing
from the cache except where noted:

| Job | Id | Read in the log |
| --- | --- | --- |
| Check, test and build (all but the two longest) | 145329808381 | 200 of 200 tasks, 0 cached |
| Check, test and build of the CLI and the catalog's domain | 145329808392 | 11 of 11, 0 cached; `CheckProfile.test.ts` 39 tests; `docs check, whole` 31 tests |
| The root laws | 145329808492 | 88 of 88, 0 cached; `docs:check OK`; `patches:prove OK  10 patches` |
| The documentation laws | 145329808647 | 381 of 381, 0 cached |
| Check and test the catalog's screens | 145329808510 | 6 of 6, 0 cached; 97 files, 736 tests |
| Two reviewers on one draft | 145329808451 | `two-reviewers OK  both screens after the reload show the chosen behaviour` |
| The model against the review region | 145329808662 | `ReviewModelFold.fold.test.ts` 13 tests; 1 of 2 tasks a cache hit (below) |
| Check, test and build (the roll-up) | 145335590874 | rest, laws, web, slow, two-reviewers: all `success` |

The fold comparison is the exception. Turbo replayed its log ("cache hit, replaying logs 5dcb5eb830c33e1b"), so
the 13 passing cases come from an earlier run whose inputs hashed the same. Under that hash they hold for this
revision, but this run did not execute them again.

Staging deployed this revision. In [Deploy run 47417123990](https://github.com/beep-effect/inventory-import/actions/runs/47417123990),
the [Staging job](https://github.com/beep-effect/inventory-import/actions/runs/47417123990/job/145335695190) checked
out `3e50fcd05` and passed "Deploy unless a newer commit of main passed". "Deploy staging" then logged
"Done: 2 succeeded" for `stage: 'staging'`.

## Scores

The baseline (9.2 at `48456a40`) is in the [exploration](../../../explorations/repository-acceptance/README.md).
Each measure is scored against [the acceptance criteria](../SPEC.md#acceptance) on `3e50fcd05`. Evidence from an
earlier revision counts only where nothing it covers has changed since.

| Measure | Weight | Baseline | Now | Meets the bar |
| --- | --- | --- | --- | --- |
| Architecture and maintainability | 25% | 9.0 | 10 | yes |
| Verification | 25% | 9.5 | 10 | yes |
| Reproducibility and onboarding | 20% | 9.2 | 9.5 | no |
| Release confidence | 15% | 9.0 | 9.5 | no |
| Documentation and standards | 15% | 9.2 | 9.5 | no |

The weighted score is 9.75. That figure cannot close the goal: three rows are below 10.

### Architecture and maintainability: 10

The trace runs from the ordinary Review screen to the model and back. At `3e50fcd05`,
`packages/catalog/web/src/Review/ReviewBody.component.tsx:431` gives the modeled region
`keepAct: liveReviewPressOf(view.id)` and `history: liveReviewHistoryOf(view.id)`. Both are defined in
`packages/catalog/web/src/Review/LiveReview.atoms.ts:758` and `:766`. `Draft/ReviewHistoryAct.rules.ts` builds
the group undo from the member's steps. `Draft/SendQueuedReviewAct.rules.ts` sends it. `LiveReview.atoms.ts:474`
to `:477` reads the rows before and after the receipt and names the edit that stayed (`staysAfterUndoFor`, from
`Draft/UndoStays.rules.ts`).

The comparison passes: 13 of 13 in the fold file, plus the one-person and two-person live folds, in job
145329808662 (replayed, as noted above).

The former exception is reconciled. `docs/verify.md` lines 59 to 67 and 92 to 96 separate the fallback region's
`act` from the modeled screen. The modeled screen keeps the later decision and names the row, and the fold test and
the two-reviewer journey are cited for each case. [Step 4's note](2026-12-03-step-4-after-ui-grammar.md) records the
matching change to the fold test's comments, made after UI grammar step 12 (#1022).

The fallback region still undoes the other way. That path is documented and is not the ordinary review, so it
costs no points.

### Verification: 10

- **The passing run is on this revision.** Job 145329808451 ran `journey two-reviewers --expect chosen` on the
  local two-Worker stack in Chrome 158. Fresh: "Needs a decision 24 Cannot import 21 Ready 155 All 200". After
  the accept, and on both screens after the undo and reload: "Needs a decision 23 Cannot import 21 Ready 156 All
  200". Dana was told "Row 135 was changed by Marcus Oyelaran and stays". The job asserts that Marcus's date, the
  group's fix and his name stay on that row on both screens, and that the untouched row lost the fix.
- **The failing controls are recorded.** On the former behaviour, 6 differences
  ([PLAN.md, step 4](../PLAN.md#step-4-two-reviewers-one-draft)). With `staysAfterUndo` emptied, the run exits 1
  (same section). Against a judge that accepted the wrong row, the run also fails
  ([note](2026-12-03-review-after-the-screen-move.md)).
- **Selection passes on this revision.** `CheckProfile.test.ts` passed 39 of 39 in job 145329808392. Its case
  "the two reviewers run on the review, where a draft is kept and sign-in, not on the ontology" covers the
  following:
  - Selected: the review rules, `ImportStore.adapter.ts`, the init migration and `Auth.config.ts`.
  - Selected through the transitive walk: `packages/foundation/primitive/types`.
  - Selected: the model's host and `InventoryDev.stack.ts`.
  - Skipped: `packages/ontology/src/Vocabulary.ts`, an unrelated change.

  The roll-up confirms the job ran rather than being skipped.

### Reproducibility and onboarding: 9.5, open

What holds on this revision:

- The pins are unchanged since the step 1 run at `e2f5ecc2`: Bun 1.4.4 in `packageManager` and `.bun-version`,
  and Node 22.23.4 in `.tool-versions`.
- On a fresh runner checkout, job 145329808451 ran `bun install --frozen-lockfile`, started the stack that
  `bun run dev` runs, and loaded the shipped messy sample with the counts the README gives.
- `patches:prove OK  10 patches` (job 145329808492) prints "needed" for each patch. It is the retirement signal
  on the current patch set.

What does not hold yet:

- Since `e2f5ecc2`, `README.md`, `package.json` and `bun.lock` have changed. Nobody has followed the quick start
  from a fresh clone with `bun run dev` on this revision.
- The pin rehearsal (start, candidate, outcome, recovery to the starting tracked bytes, frozen install after
  recovery) ran at pin `449ba5c` with 7 patches. Main now pins `0346630` ("pinnedOn": 2026-12-04, through
  `25aa5f823` and `e6cb922cd`) with 10 patches. `vendor/alchemy/README.md` changed by 82 lines.
- The real re-pins since then moved the pin forward. They did not record the rehearsal's recovery.

Under the constraint "rerun checks whose inputs have changed", step 1 has to run again. Benjamin decided that step 2
does not: [the two real re-pins and `patches:prove` count](../decisions/2026-12-04-count-the-real-re-pins.md) for the
pin. This row waits only on the fresh-clone quick start.

### Release confidence: 9.5, open

The deploy half is proven on this revision (Deploy run 47417123990, job 145335695190, above). The browser half is
not. The import of the 200-row sample, the reconciliation of 155 and 45, the independent inventory read and the
take-back ran on staging at `a18e7955` ([step 5](2026-12-03-step-5-hosted.md)), not on `3e50fcd05`.

Between the two revisions, the import's persistence changed: `#1095` moved `ImportBatchStore` to Drizzle, and other
drizzle step-14 PRs landed. The CI stack test's messy confirm and take-back cases passed in this run (job
145329808041), but that test is local, not staging. The SPEC asks for the deploy and the browser evidence from one
revision, so step 5 has to run again on the candidate.

### Documentation and standards: 9.5, open

From the root README on `3e50fcd05`:

- Line 63 names `apps/inventory/public/samples/items_messy.csv` and line 75 names `items_clean.csv`. Both files
  are there, unchanged since `e2f5ecc2`.
- The documented review (200 rows, 20 values fixed, 24 needing a decision, 21 that cannot import, 155 ready)
  matches the CI journey's fresh reading of 24, 21, 155 and 200. That job did not read "20 values fixed".
- `docs:check OK` (job 145329808492). I also ran `bun run beep docs check` on this branch.

The criterion asks for the quick start to be followed in a fresh checkout and compared on screen. The last time
anyone did that was at `e2f5ecc2`, and the README has changed since. The same rerun as step 1 closes this row.

## What stands between the goal and done

One row, added to the plan as step 7. Its owner is the repository acceptance implementer; the steps it reruns are
the ones that need staging test access.

1. On one candidate revision, follow the quick start in a fresh clone (step 1) and compare the screen with the
   README.
2. Run the hosted import and take-back on staging at that same revision (step 5).
3. Re-rate on that revision with its hosted CI.

The pin rehearsal (step 2) is not repeated, by [Benjamin's decision](../decisions/2026-12-04-count-the-real-re-pins.md).

The reason is the same for every row: its inputs changed after its evidence was recorded. No defect was found.
