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
| 3 | The check in CI, report-only on the commits a pull request adds; a week of reports written here | the evidence before it enforces | step 2 | doing [interim reading](history/2026-12-15-report.md) |
| 4 | `beep commits prepare` and lefthook's `prepare-commit-msg` | trailers nobody has to remember | step 2 | done |
| 5 | The record: `pr open` rolls the trailers into the body; read whether the merge queue's commit keeps them | the merge commit as the record, or Benjamin's choice of another | step 4 | done |
| 6 | `beep commits query` as JSON lines, old history through the same table | the history for the knowledge base | step 1 | done |
| 7 | The check enforces; `docs/commands.md` and `CLAUDE.md`'s commit rule; the closing note | the goal's proof | steps 3 to 6 | todo |

## Report week

[PR 1536](https://github.com/beep-effect/inventory-import/pull/1536) put the report in the
[plan job](../../explorations/change-taxonomy/decisions/2026-12-09-the-commit-report-runs-in-the-plan-job.md)
on December 9 at 22:41:31 UTC. The week ends December 16 at 22:41:31 UTC. Through December 15 at 06:27 UTC,
a [local replay](history/2026-12-15-report.md) found 1,308 of 1,320 non-merge commits missing a class.
Keep reporting. At the end of the week record the hosted findings and check fresh commits after the hook fix
before switching on enforcement. Verify the merge record separately against the Step 5 acceptance criterion.
