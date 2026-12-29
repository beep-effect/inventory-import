---
type: Plan
title: The person's session, plan
description: The steps from a prepared session to a recorded one - Benjamin runs it, the agent turns each problem it found into a fix or a question, and the hold on new machinery ends.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`.

| # | Step | Whose | Status |
| --- | --- | --- | --- |
| 1 | Benjamin runs the session with one operations person and pastes the record here ([guide](guide.md)) | Benjamin's | dropped |
| 2 | Each problem in the record becomes a fix with its pull request, or a question put to him | the agent's | dropped |
| 3 | A dated line in the exploration's `DECISIONS.md` ends the hold; this goal's `status` is `done` | the agent's | dropped |

Step 1 was Benjamin's alone: nothing could start until he had run it.

## 1. The session

**Prepared, 2026-11-26**, as step 3 of [focus-and-friction](../focus-and-friction/PLAN.md). [SESSION.md](SESSION.md)
holds the page the person reads, what Benjamin watches for, and the record he fills in and copies here. Its screen
words were read on screen from the messy sample on an empty database at `5aa253aa`; if the screens change before the
session, read them again first.

**Not done.** Benjamin runs it: one operations person with a spreadsheet they really use, on `bun run dev` on his
machine, him beside them. The record goes below this line.

**Prerequisite verified on December 20.** The [signed-in Sutton walk](https://github.com/beep-effect/sutton-map/blob/7e7fad22610d85e25e50575e7adef6a18d42e6e7/explorations/sutton-product-map/research/08-the-signed-in-walk.md)
recorded 71 states and 83 transitions on December 9. That satisfies the
[ordering decision](decisions/2026-12-14-person-session-stays-parked-behind-sutton-walk.md).
The walk covered empty inventory lists. Step 1 still needs observations from a person importing
their own spreadsheet. The goal was dropped before that
session was held.

## 2. What it found

**Not done.** One line per problem in the record, each "a fix" (its pull request) or "a question for Benjamin" (put by
dialog, answered in the root `DECISIONS.md`).

## 3. Close

**Not done.** The dated line that ends the hold, `status: done` in SPEC, and a closing note here.

## Closing note

Dropped on 2026-12-29 by [Benjamin's decision](../../explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md).

- **What works and stays.** The prepared session: [SESSION.md](SESSION.md), the [guide](guide.md) and the Sutton walk
  that came before it.
- **What stopped.** No session was run, so no person who did not build the import has been recorded using it on their own
  file. The gap is not closed. The hold on new machinery waited for that session, so it has nothing left to wait for.
- **How to take it up again.** Record a new answered decision and set the SPEC's `status` to `active`. Read the screen
  words in SESSION.md against the app again, then start at step 1.
