---
type: Plan
title: "agent-record, plan"
description: The nine steps of the agent-record goal, a pull request each, and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the
[brief](../../explorations/agent-metrics/BRIEF.md) holds the sketch. Status is `todo`, `doing`, `done` or
`dropped`, and nothing else is written in that cell but a link: a lane's notes go in `history/<date>-<lane>.md`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Benjamin's first: the package layout and family. Then the five layers as Effect Schemas and the ports (a source reader, a redactor, a store of evidence, a reader of tables), no implementation; ATIF 1.8 and beep-effect's coverage shapes read first | nothing | done |
| 2 | Claude Code capture: `bun run beep agents capture` reads the enrolled repositories' sessions under `~/.claude/projects` by byte offset, sub-agent and workflow files included, into a local outbox, and writes a receipt; nothing leaves the machine | 1 | done |
| 3 | Redaction: known secret formats, high-entropy strings and the machine's own secret values replaced by typed placeholders and counted; the canary test session comes out clean on every run | 2 | done |
| 4 | The ingest Worker and the R2 bucket in the Alchemy stack: a token for each writer, append only, the sender stamped; `bun run beep agents enroll` and `bun run beep agents send`; deployed only when Benjamin asks | 3 | done |
| 5 | The rebuild: `bun run beep agents rebuild` writes the Witness tables as date-partitioned Parquet beside the evidence, each row with its parser's version, a file it cannot read an "unread" row; the reader of tables over them in DuckDB, its driver package made with `bun run beep create-package` | 4 | done |
| 6 | Benjamin's first: how the private notice reaches him, and its threshold. Then capture and send on a schedule on the machine, and the Worker's daily cron reading the receipts | 2, 4 | done |
| 7 | Erase: `bun run beep agents erase` removes a session or a secret by fingerprint through the Worker, rebuilds without it, and leaves a tombstone | 4, 5 | done |
| 8 | Claims: the same-run, part-of and spawned-by rules over Claude Code's own records (a session, its sub-agents and its workflow children) | 5 | done |
| 9 | Benjamin's first: the order of the other harnesses (T3 Code, Codex, Grok proposed). Then the next harness, one a pull request, each declaring how its store is captured | 8, `agent-outcomes` 5 | doing [Decision](decisions/2026-12-03-t3-code-first.md) |

Before step 1 starts, Benjamin says to start this goal: it is seeded only, and no session builds it until he does
([the brief matches](../../explorations/agent-metrics/decisions/2026-12-03-the-brief-matches.md)).
