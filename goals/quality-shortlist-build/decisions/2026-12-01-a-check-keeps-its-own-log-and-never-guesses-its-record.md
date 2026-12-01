---
type: Decision
title: "A check writes its own log and never guesses which run record is its own"
date: 2026-12-01
state: answered
---

**Decision:** `bun run check` writes turbo's output to `.turbo/check-output.json` and, after the run, takes the newest
run record as its own. When two checks run in one worktree at the same time, each overwrote and removed the other's
log, and a failing run could print the other run's failures as its own. Should each run write a log of its own and,
when more than one new record appears, say so rather than pick one; or keep one log and pick the newest record?

**Answer:** Own log, never guess. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the
orchestrator chose Own log, never guess, the recommendation.

**Why:**
- A failure summary that may be another run's sends the person to fix the wrong thing; no summary, with the log
  named, sends them to the right file.
- turbo's run records hold nothing that tells two runs apart, so any pick is a guess.

**What the person reads** when a failing run overlapped another, after "Check failures":

> Another check ran in this worktree at the same time: 2 new run records appeared, and none can be told to be this
> run's, so no failure summary is printed. This run's log is .turbo/check-output.<id>.json.

That log is kept; every other run's own log is removed when it ends.
