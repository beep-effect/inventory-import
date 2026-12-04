---
type: Plan
title: "doc-loop, plan"
description: The steps of the doc-loop goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
Status is `todo`, `doing`, `done` or `dropped`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The code hash per export and `bun run beep docs stale` | `doc-standard` | done |
| 2 | The lens, the verdict schema and the verifier | 1 | done |
| 3 | `bun run beep docs loop <package>`, one pull request, run once on a real package | 2 | doing |
| 4 | The no-churn rule proved by a second run; `docs/agents.md` | 3 | doing |

## Workstation evidence

`bun run beep docs loop @beep/csv --apply-only` reviewed 86 documentation targets in a dedicated worktree.
The Opus verifier confirmed that the `CsvIndex` example omitted the rejected inputs that distinguish the schema
and that the `FieldStart` block described all parser modes. It refuted the finding about an empty record because
the code supplied for `recordWidth` establishes only bounds, leaving the reader's behavior unproved. Codex applied
the two confirmed replacements. The same command then reported no documentation findings and left the source and
both ledgers byte-for-byte unchanged. The combined documentation pull request carries the verdicts and receives
the hosted checks.
