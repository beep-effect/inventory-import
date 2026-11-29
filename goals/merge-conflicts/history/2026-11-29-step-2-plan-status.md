---
type: History
title: "Step 2: a plan's status cell is one word"
description: What step 2 of the merge-conflicts goal built, how the 103 longer cells were shortened, and what was done by hand.
from: goals/merge-conflicts
---

# Step 2, 2026-11-29

Built on the branch `merge-conflicts/step-2-plan-status`, on Benjamin's three answers of the day
([four words](../../../explorations/merge-conflicts/decisions/2026-11-29-plan-status-four-words.md),
[the old notes in history](../../../explorations/merge-conflicts/decisions/2026-11-29-old-status-notes-in-history.md),
[every plan at once](../../../explorations/merge-conflicts/decisions/2026-11-29-plan-status-every-plan.md)).

- **The rule is part of `docs check`** (`packages/tooling/tool/cli/src/commands/Docs/PlanStatus.check.ts`), as the
  freeze is: no line in `package.json`, no name in the three `check` lines.
- **What it reads**: every `goals/<goal>/PLAN.md`, and in it every table that has a heading named `Status`, whatever
  its letter case and wherever the column is. So it holds the table of steps and any other table of a plan that has
  such a column (`quality`'s table of the files it split).
- **What a cell may hold**: `todo`, `doing`, `done` or `dropped`, alone or followed by one link. A row with fewer
  cells than its heading has an empty status, and is refused.

## The 103 cells

Before: 303 status cells in 29 plans, 103 of them not one word, in 16 plans. After: 297 cells, each one word.

- **95 shortened by a rule**, with a throwaway script that is not committed. The word is the cell's own first word
  where that is one of the four (74 cells start `done`, `doing` or `todo`). For the rest: `built` and `partly` became
  `doing` (built, and something still waits or is not seen); `his`, `waits for ...`, `Dependency` and `Open` became
  `todo`; `moved` and `left whole` became `dropped`; `quality`'s step 3, half moved and half done, became `done`;
  `repository-acceptance`'s steps 4 and 5, which say what is done and what waits, became `doing`.
- **Their text is kept word for word** in `goals/<goal>/history/2026-11-29-status-notes.md`, eleven files, under the
  first cell of each row, and each shortened cell links to it. Only the path of a link inside a note was changed, so
  that it reads from the `history/` folder.
- **Six rows left their table, by hand**: a row numbered `—` with the status `—` is not a step (an exception to the
  law, merging each pull request). In `commands-only`, `idiom-rules`, `import-organization` and `shape-rules` they
  are now one sentence under the table: "Not steps, and Benjamin's throughout: ...".
- **Two rows of `erp-vocabulary` were mended, by hand**: steps 5 and 6 had an empty cell too many (`||`), so `done`
  sat outside the status column.

## Two plans that arrived while the pull request was open

`main` gained `goals/change-classification/PLAN.md` and `goals/forms/PLAN.md` before this merged, with 15 longer cells
(`done ("Step 1" below)`, `built ...`, `Open`, `Benjamin's`). The same script shortened them when the branch met
`main`: `Open` and `Benjamin's` became `todo`, `built` and "the documents are written; the runs wait on the merges"
became `doing`, and each note is in that goal's `history/2026-11-29-status-notes.md`. The tree then has 326 status
cells in 33 plans.

## Seen

- `bun run beep docs check` on the tree: "the 297 status cells of 29 plans are each one word of todo, doing, done,
  dropped".
- Three cells of this goal's plan changed to `doing: half of it, see below`: `docs check` exited 1 and named
  `goals/merge-conflicts/PLAN.md:18`, `:19` and `:21` with the cell and where the rest goes. The plan was put back.

## Not built

- Nothing reads a `history/` file's name or frontmatter beyond what the OKF validator asks of any file.
- The word each cell got is a reading of what the cell said. The owner of a goal who reads a step differently
  changes the one word.
