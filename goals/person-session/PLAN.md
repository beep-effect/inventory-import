---
type: Plan
title: The person's session, plan
description: The steps from a prepared session to a recorded one - Benjamin runs it, the agent turns each problem it found into a fix or a question, and the hold on new machinery ends.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`.

| # | Step | Whose | Status |
| --- | --- | --- | --- |
| 1 | Benjamin runs the session with one operations person and pastes the record here ([guide](guide.md)) | Benjamin's | todo |
| 2 | Each problem in the record becomes a fix with its pull request, or a question put to him | the agent's | todo |
| 3 | A dated line in the exploration's `DECISIONS.md` ends the hold; this goal's `status` is `done` | the agent's | todo |

Step 1 is Benjamin's alone: nothing can start until he has run it. A `/goal` run on this packet stops when step 1 is
the only work left ([goals](../README.md), "Running a goal with `/goal`").

## 1. The session

**Prepared, 2026-11-26**, as step 3 of [focus-and-friction](../focus-and-friction/PLAN.md). [SESSION.md](SESSION.md)
holds the page the person reads, what Benjamin watches for, and the record he fills in and copies here. Its screen
words were read on screen from the messy sample on an empty database at `5aa253aa`; if the screens change before the
session, read them again first.

**To do.** Benjamin runs it: one operations person with a spreadsheet they really use, on `bun run dev` on his
machine, him beside them. The record goes below this line.

**Prerequisite verified on December 20.** The [signed-in Sutton walk](https://github.com/beep-effect/sutton-map/blob/7e7fad22610d85e25e50575e7adef6a18d42e6e7/explorations/sutton-product-map/research/08-the-signed-in-walk.md)
recorded 71 states and 83 transitions on December 9. That satisfies the
[ordering decision](decisions/2026-12-14-person-session-stays-parked-behind-sutton-walk.md).
The walk covered empty inventory lists. Step 1 still needs observations from a person importing
their own spreadsheet. The hold on new machinery continues until that session is recorded.

## 2. What it found

**To do.** One line per problem in the record, each "a fix" (its pull request) or "a question for Benjamin" (put by
dialog, answered in the root `DECISIONS.md`).

## 3. Close

**To do.** The dated line that ends the hold, `status: done` in SPEC, and a closing note here.
