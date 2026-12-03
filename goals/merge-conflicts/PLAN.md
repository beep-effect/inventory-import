---
type: Plan
title: "merge-conflicts, plan"
description: The seven steps of the merge-conflicts goal, a pull request each, and their status.
from: explorations/merge-conflicts
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the
[brief](../../explorations/merge-conflicts/BRIEF.md) holds the sketch. Status is `todo`, `doing`, `done` or
`dropped`, and nothing else is written in that cell but a link: a lane's notes go in `history/<date>-<lane>.md`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Decision and verdict folders; the freeze law; `beep decisions list` and `move`; `CLAUDE.md`, the two READMEs and the skills brought in line | nothing | done |
| 2 | The plan status law; `history/` named in `goals/README.md`; existing cells shortened | 1 | done [notes](history/2026-11-29-step-2-plan-status.md) |
| 3 | `Encoded.types.test.ts` ignored and written by a turbo task before the type-check | nothing | done [notes](history/2026-11-29-step-3-encoded-generated.md) |
| 4 | Ledgers moved to `<package>/ledgers/<law>.json` | nothing | done [notes](history/2026-11-29-step-4-ledgers-per-package.md) |
| 5 | Tiers in the CLI; scripts and turbo tasks in name order, by a law | the `commands-only` step that changes `package.json` scripts | done [notes](history/2026-11-29-step-5-tiers-sorted.md) |
| 6 | The sweep standard and the `sweep` label check in `beep pr open` | nothing | done |
| 7 | `beep conflicts census`; the 50-merge count | 1 to 6 | doing [notes](history/2026-11-29-step-7-census.md) |
| 8 | A law that refuses the lines of a merge conflict in any file git would commit (`beep laws conflict-markers`) | nothing | done [notes](history/2026-11-29-conflict-markers-law.md) |
| 9 | `beep pr open` refuses a branch that puts a file back to its copy before a change `main` has (pull request 263) | nothing | done [notes](history/2026-11-29-pr-open-revert-guard.md) |
| 10 | `docs/commands.md` generated from the commands' own rows (`beep docs commands`), refused by `docs:check` when out of date | 7 | done [notes](history/2026-11-29-step-7-census.md) |

## Acceptance, 2026-12-03

Two items of [SPEC](SPEC.md) are open. The census on research 01's commit gives its counts but two (source and tests
259 against 253; bookkeeping only 98 against 99). The 50-merge count after step 10's merge (`6a1c34ad`) fails, 4 of
50, and the plans conflicted 18 times after it. Which files, why, and what was found:
[the step 7 notes](history/2026-11-29-step-7-census.md), "The count again, 2026-12-03".
