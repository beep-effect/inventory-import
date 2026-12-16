---
type: History
title: Independent rating of step 7
description: The five acceptance measures scored on the closing candidate bde4b2ac8, with the first take-back conflict traced to the code.
---

# Independent rating of step 7, 2026-12-05

The candidate is `bde4b2ac89b876c80f31b28617141f03f9efd411`, the main merge of
[#1161](https://github.com/beep-effect/inventory-import/pull/1161). The evidence rated is
[#1199](https://github.com/beep-effect/inventory-import/pull/1199) at `cda532c4dc261a2cf7bbcc6b5f94fb2ebae6da15`, still
open when this was written, and its [rerun record](2026-12-05-step-7-closing-rerun.md). I did not do that work. I
checked its claims against the hosted job lists and logs, the candidate's tree and the rerun's saved exports. I made
no staging writes and did not drive the browser myself: every on-screen reading below is the rerun's, and is marked
so where it matters.

## The candidate and its gate

| Claim | What I read | Holds |
| --- | --- | --- |
| CI on the candidate | `gh run view 47475316078`: event `push`, branch `main`, `headSha` the candidate, `completed`, `success`, 15 jobs, each `success` | yes |
| Two reviewers | job 145533252082 logs `Needs a decision 24 Cannot import 21 Ready 155 All 200` once and the post-accept split (23/21/156/200) three times, "Row 135 was changed by Marcus Oyelaran and stays" and `two-reviewers OK  both screens after the reload show the chosen behaviour` | yes |
| Model comparison | job 145533252479: `ReviewModelFold.fold.test.ts (13 tests)`, replayed from turbo cache key `68109d31936c4e6d` (same inputs hash, not re-executed in this run) | yes, replayed |
| Root laws | job 145533252274: `docs:check OK` over 1,873 documents and `patches:prove OK  10 patches: each one's test fails with that patch alone left out` | yes |
| CLI and domain | job 145533252327: `CheckProfile.test.ts` 39 tests, `Review.story.test.ts` 53 tests | yes |
| Staging deployed the candidate | Deploy run 47476075280 (`workflow_run`; its top-level `headSha` `1ac8f3083` is the workflow's revision), job 145535734805 `success`, completed 03:59:23 UTC. Checkout `ref: bde4b2ac8…`, `HEAD is now at bde4b2ac8`; the guard ran `ci staging-turn "bde4b2ac89b876c80f31b28617141f03f9efd411"`. The plan was `1 to update`: `[Website] update`, every other resource `noop`, including `[ModelWorker]`; the deploy logged `[Website] updated` and `Done: 1 succeeded (10.0s)` | yes |
| No newer staging deploy during the journey | the Deploy runs on main around it started 03:57:10, 03:58:02 (this one) and 04:07:30 UTC; the journey ran 04:03 to 04:05 | yes |

The ModelWorker was `noop`: alchemy found its inputs unchanged from the Worker already deployed, so the model the
journey reached is the candidate's. That is inferred from the plan, not from a hash read off the Worker.

`bun run check:full` on the workstation: the earlier lane's log in this worktree (`.scratch/candidate-check-full.log`,
at `cda532c4d`, the candidate plus one documentation commit) ends `2 of 682 tasks failed`: five `@beep/agent-record`
tests (the first asserts a report of "2 sub-agent or workflow files", which depends on the machine's own agent files)
and `GeneratedPages.slow.test.ts` (local Git 2.53.0; the hosted slow job used 2.56.1). Neither touches the import.
The hosted runs passed both: [package job](https://github.com/beep-effect/inventory-import/actions/runs/47475316078/job/145533252459)
and [slow job](https://github.com/beep-effect/inventory-import/actions/runs/47475316078/job/145533252301). Under
Benjamin's standing rule that hosted CI is the full-check gate (as in [step 6](2026-12-04-step-6-rerate.md)), I take
run 47475316078 as the gate. I did not rerun `check:full` myself.

## The recorded counts, checked

From the candidate's CSVs and the rerun's saved reads (`.scratch/` of the `repository-acceptance-7` worktree):

- `items_messy.csv` parses to 200 data records (plus a blank record at file record 123, which the app keeps in its
  numbering, and two records with a line break inside a quoted cell). `items_clean.csv` parses to 25.
- The downloaded `not-imported.csv` has 45 rows, 45 distinct `Row` values and no blank "Why it was not imported"
  cell (row 4: "SKU YDR-8742 is also on row 10 with different values. Keep one row, or leave one out."). All 45 rows
  match a source record field for field.
- The independent inventory read after Confirm (`imported.json`) holds 155 items. Taking the 45 left-out records
  out of the source leaves 155, and their SKU and name pairs, counted with repeats, match the stored items with 0
  missing and 0 extra.
- `baseline.json` and `final.json` each hold 0 items. The rerun's comparison by ID and stored value (0 missing,
  0 extra, 0 changed) follows trivially from two empty reads.
- 155 + 24 + 21 = 200 on the review; 155 imported + 45 not imported = 200 on the Result; 155 taken back + 45 not
  imported + 0 imported + 0 already there = 200 after the take-back. The on-screen readings are the rerun's.

## Scores

The [SPEC](../SPEC.md#acceptance) scores each of five measures out of 10 and closes the goal only when all five earn
10 on their own; a weighted score cannot close a row. Deductions use the half-point size used in
[step 6](2026-12-04-step-6-rerate.md).

| Measure | Weight | Score | Meets the bar |
| --- | --- | --- | --- |
| Architecture and maintainability | 25% | 10 | yes |
| Verification | 25% | 10 | yes |
| Reproducibility and onboarding | 20% | 10 | yes |
| Release confidence | 15% | 9.5 | no |
| Documentation and standards | 15% | 10 | yes |

Weighted: 9.925. **The bar is not met**: release confidence is below 10.

**Architecture and maintainability, 10.** At the candidate the ordinary
[Review body](../../../packages/catalog/web/src/Review/ReviewBody.component.tsx) wires row and group presses and
history to [LiveReview](../../../packages/catalog/web/src/Review/LiveReview.atoms.ts);
[ReviewHistoryAct](../../../packages/catalog/web/src/Draft/ReviewHistoryAct.rules.ts) builds the group undo from the
member's steps, [SendQueuedReviewAct](../../../packages/catalog/web/src/Draft/SendQueuedReviewAct.rules.ts) sends it,
and [UndoStays](../../../packages/catalog/web/src/Draft/UndoStays.rules.ts) names the edit that stayed. The fold
comparison passes (13 cases, replayed under an unchanged input hash). The [fold test](../../../packages/catalog/web/test/Review/ReviewModelFold.fold.test.ts)
and [Verify](../../../docs/verify.md) separate the fallback region's undo from the modeled screen's, as step 6 found.
Nothing here changed in a way that reopens it.

**Verification, 10.** The browser regression ran on the candidate (job 145533252082) with the asserted outcome on both
reloaded screens and the stay notice. The failing controls are recorded in [PLAN step 4](../PLAN.md#step-4-two-reviewers-one-draft).
Selection passes on the candidate: `CheckProfile.test.ts` 39 of 39 in job 145533252327, whose two-reviewer case selects
review, persistence, a migration, sign-in and the transitive shared types package and skips the ontology.

**Reproducibility and onboarding, 10.** The rerun's clean clone sits at the candidate (`git rev-parse HEAD` in it
prints the full SHA; origin is the repository). Its saved logs show `601 packages installed [4.03s]` from the frozen
lockfile, the ModelWorker ready at `localhost:1338`, the Website at `localhost:1337` and `Done: 8 succeeded (22.3s)`.
The messy sample was loaded in the browser on that clone (rerun's reading). The pin rehearsal is not repeated by
[Benjamin's decision](../decisions/2026-12-04-count-the-real-re-pins.md); the root laws on the candidate report all 10
patches still needed, which is how `patches prove` names one for retirement.

**Release confidence, 9.5.** Everything the SPEC lists holds on the candidate: the deploy step completed with the
candidate checked out and guarded; the dedicated organization started empty with none of the 192 sample SKUs; the
sample went in as supplied through the browser; 155 imported and 45 left out reconcile with the source, the Result
and an independent read (checked above); the take-back left an inventory equal to the baseline. The half point is
lost because the person's first press of the Result step's own "Take back this import" button was refused with
HTTP 409 and left all 155 items, and the cause is in the product, not the rerun (next section). The data stayed
safe and the counts stayed true, which is why it is half a point and not more.

**Documentation and standards, 10.** The [root README](../../../README.md)'s two paths resolve to
`apps/inventory/public/samples/items_messy.csv` and `items_clean.csv`. The review counts the README gives (200 rows,
20 fixed, 24 needing a decision, 21 cannot import, 155 ready) match the hosted two-reviewer log for 24/21/155/200 and
the rerun's screen for all five. The README's "20 values fixed for you" against the screen's "20 values fixed
automatically" agrees in number and meaning; I do not count the wording. `docs:check OK` on the candidate in the root
laws job.

## The take-back conflict

**Not an artifact of the rerun.** The rerun's driver (`.scratch/browser.cjs`) is a Playwright page: it clicked the
Result step's button and the dialog's "Take back 155 items", and its direct requests were GETs. The POST was the one
the screen sends.

**What the code does.** The Result step offers the button whenever D1 holds a confirm in force with an item that can
be removed (`canTakeBack` in [ResultStep.screen.tsx](../../../packages/catalog/web/src/Result/ResultStep.screen.tsx)).
The press sends `seen`, the model's last change as the view read it from `DraftRows`
([takeBackImport](../../../packages/catalog/web/src/Import/Imports.atoms.ts),
[pressPicture](../../../packages/catalog/domain/src/Confirm/ConfirmPress.rules.ts)). The
[handler](../../../packages/catalog/domain/src/Import/Imports.handler.ts) sends the take-back to the model first; the
[command](../../../packages/catalog/domain/src/Import/commands/TakeBackImport.command.ts) refuses with
`ReviewMovedOn` when `seen` is not the last change, then with `ItemsStillBeingWritten` while `writtenAt !==
confirmedAt`. The handler answers those as 409 `DraftMoved` (detail `MovedTakeBack`) and 409 `DraftBusy` (detail
`StillWriting`). Both refusals come before [`ImportStore.takeBack`](../../../packages/catalog/host/src/ImportStore.adapter.ts)
runs its atomic batch, so nothing is written. `writtenAt` catches up only when the
[item-writing saga](../../../packages/catalog/domain/src/Item/CreateItems.saga.ts) has sent 155 item commands, waited
for each piece's projection and recorded `MarkItemsWritten`; that event does not move the change number, so a view
read before it still carries a valid `seen`. The Confirm answer waits only for `DraftRows` to read the confirm
(`settled` in [Models.service.ts](../../../apps/inventory/src/server/Models.service.ts)), and a timeout there is only
logged.

**Which refusal it was.** The rerun kept the status, not the body, so the tag is not verified. The most likely is
`DraftBusy`/`StillWriting`: a press shortly after Confirm, while the saga was still writing, refused, then a later
press that succeeded. A `DraftMoved` from a `seen` read while `DraftRows` lagged past the `settled` timeout also fits;
the failure handler refetches the view, so the second press would carry a fresh `seen` either way.

**Race, artifact or defect: a defect the person can hit.** Any editor who presses Take back soon after a large
Confirm can meet it. The screen offers an action that the model already knows it will refuse, because the button reads
D1 and not the model's write state.

**What the person sees.** The dialog closes and a toast appears. For `DraftBusy` it reads "Nothing was written" /
"Something kept changing meanwhile. Try again in a moment.": the specific sentence the contract carries for this case
("The items of items_messy.csv are still being written, so nothing was taken back. Take it back again in a moment.")
never reaches the screen, because [importRefusalFor](../../../packages/catalog/web/src/Import/ImportWords.rules.ts)
handles only `DraftMoved` and `ImportNotFound`, and `reasonOf` in [SayError](../../../packages/client/src/SayError.rules.ts)
reads only access reasons and plain `reason` fields. For `DraftMoved` it reads "That did not work" / "items_messy.csv
changed since your screen read it, so nothing was taken back. Look at it again, then take it back." The rerun did not
capture which toast appeared.

**Counted correctly.** Yes. After the refusal the Result still read Imported 155, Not imported 45, Already there 0,
All 200, and the inventory read returned 155. After the retry it read Taken back 155, Imported 0, Not imported 45,
Already there 0, All 200, and the inventory was empty. Nothing was half done.

**Deduction.** Half a point from release confidence, as scored above: the take-back the SPEC asks for needed a second
press of an offered button, and on the likelier path the screen hides the one sentence that would tell the person to
wait.

**Smallest reproduction (derived from the code, not run).** On a local two-Worker stack with an empty organization,
confirm a one-row valid CSV with the item-writing saga's `MarkItemsWritten` held back (D1's confirm completes). Open
its Result, press "Take back this import" and confirm. Expect HTTP 409 `DraftBusy` with detail `StillWriting`, the
generic "Nothing was written" toast, the item still stored and the Result still Imported 1. Release the mark and
press again: expect 200 and an empty inventory. A screen test of the toast alone needs only a stubbed take-back that
fails with `DraftBusy { detail: StillWriting }`.

## What keeps the goal open

Release confidence is at 9.5. Closing it needs a change to the take-back (the button waiting on the model's write
state, or the refusal's own sentence on screen, or both) and a new hosted take-back on a revision that has it. Which,
and who owns it, is Benjamin's call; the plan's step 7 stays `doing` until then.
