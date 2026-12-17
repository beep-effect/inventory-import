---
type: Plan
title: "commit-record, plan"
description: The steps of the commit-record goal in order, what each returns and waits on.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`. A lane
writes what it measured in `history/<date>-<lane>.md` and links it from its status cell.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | The census, the fifteen classes and the alias table (`beep changes census`, research 04) | the vocabulary every later step reads | nothing | done |
| 1 | The vocabulary moved to one `commands/Commits/` module; the trailer schemas (`Change-Class`, `Advances`) | one source for census and commits | step 0 merged | done |
| 2 | `beep commits check <range>` with commitlint's parser and the table tests | the check, run by hand | step 1 | done |
| 3 | The check in CI, report-only on the commits a pull request adds; a week of reports written here | the evidence before it enforces | step 2 | done [report week](history/2026-12-16-report-week.md) |
| 4 | `beep commits prepare` and lefthook's `prepare-commit-msg` | trailers nobody has to remember | step 2 | done |
| 5 | The record: `pr open` rolls the trailers into the body; read whether the merge queue's commit keeps them | the merge commit as the record, or Benjamin's choice of another | step 4 | done |
| 6 | `beep commits query` as JSON lines, old history through the same table | the history for the knowledge base | step 1 | done |
| 7 | The check enforces; `docs/commands.md` and `CLAUDE.md`'s commit rule; the closing note | the goal's proof | steps 3 to 6 | doing |

## Blocker

None. Step 0 is in `main`.

## Open, to settle in the step that meets it

- Step 5: whether GitHub's merge queue puts the pull request's body in the merge commit. If not, the record's home is
  Benjamin's choice (the body plus `git notes`, or another).
- Step 3: whether the report runs in the plan's first stage (check-selection step 2) or in its own job.
