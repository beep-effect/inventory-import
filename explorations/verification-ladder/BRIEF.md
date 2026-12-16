---
type: Brief
title: Brief
description: "One goal from the verification ladder: a take-back whose request is cut off between the model's write and D1's leaves the two holding different answers in silence; the goal first shows what a person can do in that state, then makes the Result step say it or brings the two back together."
---

# Brief

Written from [report 05](research/05-trial-4-a-take-back-stopped-midway.md) and the decision that
[a take-back cut off between its two writes gets a goal](decisions/2026-12-10-a-hung-up-take-back-gets-a-goal.md).
The packet's other findings need no goal: the two waits have their tests, the verify skill and its two journeys are
built, Bombadil stays on demand, and D1's take-back batch gets a
[slow test of its own](decisions/2026-12-10-the-take-backs-batch-gets-a-slow-test-now.md).

## Problem

A take-back is two writes in one request (`takeBack` in `packages/catalog/domain/src/Import/Imports.handler.ts`):
the model first (`TakeBackImport` to the model Worker, whose saga walks the items in steps of 64, about 5 seconds
for 155 items while the request waits), then D1 in one batch (`importTakeBack.ts`). What a person sees is read from
D1.

When the request is cut off between the two, by a dropped connection in trial 4's run E2, the model holds the
import taken back and its item rows gone, while D1 still holds every item imported. Nothing is written to Activity
or the logs. The Result step shows the import whole, with Take back offered; only a second press brings the two
together, and the log then says `The catalog's model and D1 disagree: D1's write goes ahead`. Trial 4's run E3 left
the same split by another road: D1 refused its batch after the model had walked every item, though there a failure
line was recorded.

The person is shown an import that looks whole while the model has dropped it, and is given no reason to press
again.

## Appetite

Small: one goal, a few steps, inside `packages/catalog` and the site's `Models.service.ts`. It starts only when an
active goal has closed ([one in, one out](../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md)),
behind `goals/workflow-table`.

## Sketch

1. **Show the state first.** On a stack, put an import into the split (the model taken back, D1 imported) the way
   E2 did, and record what each thing a person can do then does: reopen, confirm again, import the same file again,
   take back again, edit an item. Each is seen on screen and read from what is stored. Nothing is changed by hand.
2. **Benjamin chooses, from step 1:** the Result step says the take-back did not finish (with what to do), or the
   two are brought back together without a press (the site finishes D1's write on its next read of the import, or
   the model's take-back waits for D1's), or both.
3. **Build the choice,** with a slow test that cuts the request off between the two writes and reads both stores,
   seen failing on the code as it is.
4. **The take-back journey** (`bun run beep app journey take-back`) gains the split as a case, if step 2's answer
   can be driven from the screen.

## Rabbit holes

- Making the two writes one transaction: the model's Durable Objects and D1 cannot share one. The goal closes the
  gap a person sees, not the distance between two stores.
- Why the request waits for the whole walk (`settled`) was observed in trial 4, not traced to a line. Step 1 traces
  it before step 2 is asked, since a request that did not wait would shrink the window.
- Whether a dropped connection cancels the handler on deployed Workers as it does on the local stack is not known;
  the goal checks it on the preview, not only locally.

## No-gos

- No change to what an import's take-back means: one atomic write in D1, a changed record kept and named, the
  take-back recorded.
- No new state shown to the person without Benjamin's words for it.
