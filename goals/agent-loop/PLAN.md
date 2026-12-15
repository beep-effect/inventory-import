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
| 1 | Benjamin's: where the loop runs, how often, how many pull requests it may have open, what it must show first and what it may read, asked with the options of the day | `agent-outcomes` 5, `agent-briefings` 1 | done |
| 2 | Replay candidates: a failing case cut from a reworked or reverted session and stored on R2 | 1 | done [history](history/2026-12-04-replay-candidates.md) |
| 3 | A pull request with its evidence: one skill, rule, hook or doc changed, the evidence as counts, what it expects to move, marked as the loop's | 2, `agent-outcomes` 4 | doing [history](history/2026-12-15-weekly-rework-budget.md) |
| 4 | Settling: after the stated time, whether what it expected happened, read from the pull request's own outcome rows | 3 | todo [history](history/2026-12-04-loop-proposal.md#step-4-when-it-falls-due) |
| 5 | Record the start and release routine implementation. Benjamin answered step 1 on December 4 ([run location](../../explorations/agent-metrics/decisions/2026-12-04-the-loop-runs-on-the-rebuild-machine.md), [schedule](../../explorations/agent-metrics/decisions/2026-12-04-the-loop-runs-weekly.md), [open PR limit](../../explorations/agent-metrics/decisions/2026-12-04-one-loop-pull-request-open-at-a-time.md), [evidence threshold](../../explorations/agent-metrics/decisions/2026-12-04-five-cases-over-two-weeks-before-a-loop-pull-request.md) and [read scope](../../explorations/agent-metrics/decisions/2026-12-04-the-loop-reads-tables-outcomes-and-redacted-transcripts.md)). The implementation agent can start each procedural step as its dependencies land and [merge its own green PR](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-merge-through-the-gate-when-green.md). The scheduled loop's PRs still follow the signed design. | 1 | done |

Before step 1 starts, Benjamin says this goal begins: it is seeded only
([the brief matches](../../explorations/agent-metrics/decisions/2026-12-03-the-brief-matches.md)).
