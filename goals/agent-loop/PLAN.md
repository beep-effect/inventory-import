---
type: Plan
title: "agent-loop, plan"
description: The four steps of the agent-loop goal, a pull request each, and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/agent-metrics/BRIEF.md) holds
the sketch. Status is `todo`, `doing`, `done` or `dropped`, and nothing else is written in that cell but a link: a
lane's notes go in `history/<date>-<lane>.md`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Benjamin's: where the loop runs, how often, how many pull requests it may have open, what it must show first and what it may read, asked with the options of the day | `agent-outcomes` 5, `agent-briefings` 1 | todo |
| 2 | Replay candidates: a failing case cut from a reworked or reverted session and stored on R2 | 1 | done [history](history/2026-12-04-replay-candidates.md) |
| 3 | A pull request with its evidence: one skill, rule, hook or doc changed, the evidence as counts, what it expects to move, marked as the loop's | 2, `agent-outcomes` 4 | todo |
| 4 | Settling: after the stated time, whether what it expected happened, read from the pull request's own outcome rows | 3 | todo |

Before step 1 starts, Benjamin says this goal begins: it is seeded only
([the brief matches](../../explorations/agent-metrics/decisions/2026-12-03-the-brief-matches.md)).
