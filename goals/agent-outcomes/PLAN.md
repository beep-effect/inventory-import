---
type: Plan
title: "agent-outcomes, plan"
description: The six steps of the agent-outcomes goal, a pull request each, and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the
[brief](../../explorations/agent-metrics/BRIEF.md) holds the sketch. Status is `todo`, `doing`, `done` or
`dropped`, and nothing else is written in that cell but a link: a lane's notes go in `history/<date>-<lane>.md`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The sweep: `bun run beep agents outcomes` walks first-parent `main` from the last recorded commit and writes a merge, its pull request and its check runs; run on a schedule, re-runnable; where the schedule runs asked of Benjamin | `agent-record` 5 | done [history](history/2026-12-03-sweep.md) |
| 2 | Units of work: a small file declares this repository's kinds; a reader fills them from `goals/` and `explorations/` by the identifiers `documents-graph` gives | 1, `documents-graph` 5 | done [history](history/2026-12-03-units.md) |
| 3 | Rework: lines a merge added that later commits rewrite within 30 days, by blame, a rewrite by a later step of the same goal left out; precision measured on a hand-read sample before any number uses it | 1, 2 | done [history](history/2026-12-03-rework.md) |
| 4 | The link: sessions joined to merges from the session's own git facts, the footer as a claim, T3's crosswalk once captured; each link with evidence and a confidence; coverage reported first; whether the footer gains person, machine and a loop mark asked of Benjamin | 1, 2, `agent-record` 5 | done [history](history/2026-12-03-merge-links.md) |
| 5 | The first number: one command prints the rework rate and the red-`main` rate by model and effort, each with how many merges it could judge and how many it could not | 3, 4 | done [history](history/2026-12-03-outcome-rates.md) |
| 6 | The decisions: the agreement `decisions-frozen` 2 computes, read into an outcome row per decision; whether the quality loop writes its rounds where they last asked of him first | 5, `decisions-frozen` 2 | done [history](history/2026-12-03-decision-outcomes.md) |

Before step 1 starts, Benjamin says this goal starts: it is seeded only
([the brief matches](../../explorations/agent-metrics/decisions/2026-12-03-the-brief-matches.md)).
