---
type: History
title: "The queue's property over random orderings, 2026-12-10"
description: web-19 and tests-17's missing check, the review queue played in random orders from one tab, two tabs of one person and two people against the real catalog in memory; written, not yet run.
---

# The queue's property (web-19, tests-17)

`packages/catalog/web/test/Draft/ReviewActQueue.property.test.ts`, with its constants in `ReviewActQueue.data.ts`.
It is item 3 of the build order in [moves 3 and 4 read again](2026-12-10-moves-3-and-4-read-again.md).

Each run builds one `modelWorld` (the real `Catalog` on a manual memory host) and plays 30 numbers as plays: a row
press, a group press, a send whose answer is learned or lost on the way back, a reload, a screen catching up, held
acts tried again, and, for two tabs of one person, a tab closed and its stored queue taken up by the other. The queue
is moved by the same rules the Review step's atoms run (`waitingReviewPress`, `claimReviewAct`,
`attemptQueuedReviewAct`, `applyReviewReceipt`, `resumeActs`, `retryAfterRematch`, `retryQueuedReviewAct`,
`otherReviewQueues`). A refusal is disposed of as `LiveReview.atoms.ts`'s `sendNext` disposes of it. Three shapes: one
tab, two tabs of one person and two people. Each shape makes 8 runs (3 when `PROPERTY_RUNS=short`), and a fourth test
checks that the runs reached each case.

What it holds:

- After every play, each press is in exactly one place: a tab's queue (waiting, sent, held or not saved), the acts
  the model accepted, or let go after its refusal was said; a refused act still queued was said too.
- One act out per tab at a time, the oldest waiting one, stored as sent before it leaves the browser.
- A reload restores what the tab held.
- A command id sent again is answered with its first receipt, and a command id the model took is never refused.
- At the end, every act answered: the import's recorded `ActCounted` and `GroupCounted` are exactly the accepted acts,
  each once, at changes 1 to n, in the order accepted; each row's `own` decision is the last accepted `DecideRow` on it,
  with its change and who made it.
- Every refusal has a title and a sentence in words (`sayReviewActFailure`).

Not run: by the lane's rule nothing was run locally (no test, type check, law or lint), so the test was not seen to
pass, its time was not measured, and whether the runs reach every case is only argued.
