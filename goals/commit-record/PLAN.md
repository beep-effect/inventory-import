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
| 7 | The check enforces; `docs/commands.md` and `CLAUDE.md`'s commit rule; the closing note | the goal's proof | steps 3 to 6 | doing [verification](history/2026-12-17-close.md) |

## Closing note

The [report week](history/2026-12-16-report-week.md) covered 1,874 hosted PR runs. The plan job reported
commit errors without failing the run. After the installer fix, replay still refused 474 of 1,240 landed
commits. Benjamin chose [enforcement for new pull requests](../../explorations/change-taxonomy/decisions/2026-12-16-enforce-commit-records-on-new-pull-requests.md)
so existing branches could finish without rewriting history.

[PR 2083](https://github.com/beep-effect/inventory-import/pull/2083) put enforcement and merge records on
main. The merge queue drops the body's trailers, so the reference workflow writes a JSON note on each
first-parent merge. The CLI reconstructs the record from the branch if the note is missing or unreadable.
The [closing evidence](history/2026-12-17-close.md) covers preparation, enforcement and the independent
comparison of published notes with history.
