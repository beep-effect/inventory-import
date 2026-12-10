---
type: History
title: "catalog-12: Review reads its inputs from the model"
description: What the Review step works its review out from since catalog-12's leftover, what holds it and what is left.
---

# catalog-12: Review reads its inputs from the model

**catalog-12, leftover**: the Review step works its review out from the model. `reviewInputOf`
(`packages/catalog/web/src/Review/ReviewDraft.atoms.ts`) takes `choices`, `storedItems`, `createdIds` and
`suggestions` from `importReviewOf` (the model's `ImportReview`, asked with `atLeastShown`), and the staged rows from
`GET /imports/:id/table`, which stays HTTP as the inventory says. It no longer reads `GET /imports/:id`. It still keeps
the same object while those parts hold the same values, which now matters after every act, since each act brings the
model's read again. `currentLiveReviewOf` (`ReviewStep.atoms.ts`) drops the overlay that laid the model's four parts
over the view's, since its input is now the model's, and hands on the suggestions it was worked out with. The column
suggestions above the review (`ReviewBody.component.tsx`) read those suggestions in place of `view.suggestions`.
`suggestFixes` (`Imports.atoms.ts`) puts the answered suggestions into the held model read as well as the view.
Suggestions carry no change of the import, so no act brings the read again by itself, and without this a suggestion
asked for would wait for the next act to show.

Held by `packages/catalog/web/test/Review/ReviewInput.test.ts`, on the real model in memory (`support/modelWorld.ts`)
with `ImportReview` answering one created row and one suggestion, and `GET /imports/:id` left unanswered. The test
checks three things. The input is the model's read and the staged rows, and the row check is built from it. A second
read with the same values keeps the same input object. A suggestion asked for reaches the input without asking the
model again. No existing test fed Review's inputs through `GET /imports/:id`: the screens' tests mock the step
(`ImportPage.test.ts`, `workspace.test.ts`), and the fold and queue tests already read `ImportReview`.

**An import the model has no record of.** The decision of 2026-12-10
([old Result](../../../decisions/2026-12-10-an-import-the-model-has-no-record-of-keeps-its-old-result.md)) is about the
Result step only. Review is covered by the decision of 2026-12-04
([loaded again](../../../decisions/2026-12-04-an-import-started-before-the-model-is-loaded-again.md)): an import not
staged through the model, which the model has no picture of (`legacyReview`), shows a notice in place of the review.
Every other import was staged through the model, so it has a record. The one case left is a dev server restarted with
its models in memory. There, Review already drew nothing before this change: its decisions come only from
`ImportReview` (`liveReviewDecisionsOf`), so the skeleton stays. So no fallback to the view was built.

Not run on the machine that wrote it: no test, type check, law or lint. CI is the check, and nobody has looked at the
step on screen.

Left: confirm's `seen` and digest still come from `ImportView.press` (web-26 b). `LiveReview.atoms.ts` still asks the
view again after each act for that press, and `ReviewBody.runtime.ts` and `ReviewConfirm.atoms.ts` read it. Once
web-26 b lands, Review is off `GET /imports/:id`, which unblocks web-13 and web-14 for Review.
`packages/catalog/web/ledgers/docs-reviewed.json` was not updated for the changed doc blocks of `reviewInputOf` and
`suggestFixes`.
