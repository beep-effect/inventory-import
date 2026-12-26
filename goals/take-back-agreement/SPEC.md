---
type: Goal
title: "take-back-agreement"
description: "A take-back cut off between the model's write and D1's no longer leaves the two in silent disagreement: the state is shown on a stack first, then the Result step says it, or the two are brought back together, as Benjamin chooses, with a slow test that cuts the request off between the writes."
status: done
from: explorations/verification-ladder
---

# `take-back-agreement`

Seeded on 2026-12-10 from the [brief](../../explorations/verification-ladder/BRIEF.md), which Benjamin confirmed
matches ([decision](../../explorations/verification-ladder/decisions/2026-12-10-the-brief-matches-and-the-goal-take-back-agreement-is-seeded.md)).
New goals enter one in, one out
([decision](../../explorations/ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md)):
it waited behind `goals/workflow-table` and began on 2026-12-10, once that goal had closed
([decision](../../explorations/verification-ladder/decisions/2026-12-10-take-back-agreement-begins-after-workflow-table-closed.md)).
The research is
[report 05](../../explorations/verification-ladder/research/05-trial-4-a-take-back-stopped-midway.md).
[PLAN.md](PLAN.md) has the steps.

## Objective

1. What a person can do to an import whose take-back stopped between the model's write and D1's is known, each
   action seen on screen and read from what is stored: reopen, confirm again, import the same file again, take back
   again, edit an item.
2. Why the take-back's request waits for the model's whole walk is traced to its code.
3. After a take-back is cut off between the two writes, the person is not shown an import that looks whole with
   nothing said: the Result step says the take-back did not finish, or the two are brought back together without a
   press, or both, as Benjamin chooses from objective 1
   ([decision](../../explorations/verification-ladder/decisions/2026-12-10-a-hung-up-take-back-gets-a-goal.md)).

## Non-goals

- One transaction across the model's Durable Objects and D1.
- Any change to what a take-back means: one atomic write in D1, a changed record kept and named, the take-back
  recorded.
- The slow test of D1's take-back batch on its own: it lands apart
  ([decision](../../explorations/verification-ladder/decisions/2026-12-10-the-take-backs-batch-gets-a-slow-test-now.md)).

## Constraints

- **Benjamin chooses** between saying and mending, from step 1's record, by dialog. Every word a person is shown is
  his.
- **Design order.** Schema first, then the `Context.Service` contract, then the implementation (`CLAUDE.md`).
- **Look at it.** The state and the change are seen on screen on a fresh stack, from a real import, never stored
  rows changed by hand; the `verify-import` skill's `take-back` journey drives what it can.
- **Checked on the preview,** not only locally: whether a dropped connection cancels the handler on deployed
  Workers is not known.

## Acceptance

- [x] A history file records, for an import in the split, what each of the five actions of objective 1 did, seen on
      screen and read from what is stored, and where the request waits for the walk (file and line).
- [x] Benjamin's choice is recorded as an answered decision: a product decision, delegated to the orchestrator while
      he is away ([decision](../../decisions/2026-12-10-a-cut-off-take-back-is-finished-and-said.md)).
- [x] A slow test cuts the take-back's request off between the model's write and D1's and reads both stores; it is
      seen failing on the code before this goal and passing after. Since the model alone answers a take-back, a test
      that stops one for twenty minutes after its first items holds that the rest is taken back and nothing is counted
      twice.
- [x] The change is seen on screen on a fresh stack after a real import, and the message says what was read
      ([history](history/2026-12-10-the-mend-seen-on-screen.md)).
- [x] Every pull request of the goal names `goals/take-back-agreement` and is merged through
      `bun run beep pr merge <n> --wait --head <sha>`.
- [x] `bun run beep goals done take-back-agreement` prints `goals/take-back-agreement: complete`.

## Decisions

All in [explorations/verification-ladder/decisions/](../../explorations/verification-ladder/decisions/)
(`bun run beep docs packet goals/take-back-agreement` lists them). The ones this goal builds on:

- [A take-back cut off between its two writes gets a goal](../../explorations/verification-ladder/decisions/2026-12-10-a-hung-up-take-back-gets-a-goal.md)
- [The take-back's D1 batch gets a slow test now](../../explorations/verification-ladder/decisions/2026-12-10-the-take-backs-batch-gets-a-slow-test-now.md)
- [The brief matches](../../explorations/verification-ladder/decisions/2026-12-10-the-brief-matches-and-the-goal-take-back-agreement-is-seeded.md)
- [A cut-off take-back is finished for the person, and said](../../decisions/2026-12-10-a-cut-off-take-back-is-finished-and-said.md) (product, delegated)
- [It closes with its fix not seen on the preview](../../explorations/verification-ladder/decisions/2026-12-11-take-back-agreement-closes-not-seen-on-the-preview.md) (delegated)
