---
type: Plan
title: "decisions-frozen, plan"
description: The three steps of the decisions-frozen goal, a pull request each, and their status.
from: explorations/knowledge-format
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the
[brief](../../explorations/knowledge-format/BRIEF.md) holds the sketch. Status is `todo`, `doing`, `done` or
`dropped`, and nothing else is written in that cell but a link: a lane's notes go in `history/<date>-<lane>.md`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The freeze against `main`, with the compare lifted out of the plan law; `supersedes:` as a checked list that may name a part; the command that writes `superseded_by:` and the check of the pair; link repair let through; the two old values left; the instruction files changed; the decision on comparing with `main` | `documents-graph` 1 | done [history](history/2026-12-03-step-1-the-freeze.md) |
| 2 | Who chose, how it was asked, the options, the recommendation and the answer as fields on new decisions; agreement computed as agree, against or unknown; the list of those taken against | 1 | done [history](history/2026-12-03-step-2-who-chose.md) |
| 3 | A confirmation as its own decision with `confirms:`; the list of delegated choices not yet confirmed | 2 | done [history](history/2026-12-03-step-3-confirms.md) |

## Closing note

The freeze, who-chose fields and confirmation check are in place. Historical prose can identify candidates
for review, but only recorded choice fields establish agreement or delegation for the structured reports.
See the [closing history](history/2026-12-03-close.md) for the commands and their coverage.
