---
type: Plan
title: "agent-briefings, plan"
description: The five steps of the agent-briefings goal, a pull request each, and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the
[brief](../../explorations/agent-metrics/BRIEF.md) holds the sketch. Status is `todo`, `doing`, `done` or
`dropped`, and nothing else is written in that cell but a link: a lane's notes go in `history/<date>-<lane>.md`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The MCP server, a command of the CLI on the agent's machine, with one tool: read-only SQL over the tables; Benjamin's: whether a reader other than the MCP server on an enrolled machine is let in, and how | `agent-record` 5, `agent-outcomes` 5 | done [evidence](history/2026-12-03-step-1-witness-sql.md) |
| 2 | Briefings built on a schedule for each package and each skill from events with a stated link only, each stamped with when it was built and what it could not see; a second tool serves them | 1, `agent-outcomes` 6 | done [evidence](history/2026-12-04-step-2-private-briefings.md) |
| 3 | What was read: which briefings a session read, taken afterwards from that session's own tool calls | 2 | done [evidence](history/2026-12-04-step-3-briefing-reads.md) |
| 4 | Export to a viewer: `bun run beep agents view <session>` starts a viewer locally and sends it the session as OpenTelemetry spans | `agent-record` 5 | done [evidence](history/2026-12-03-step-4-local-viewer.md) |
| 5 | Wired in: the server added to the repository's agent configuration for each harness that takes one | 2 | done [evidence](history/2026-12-04-step-5-harness-configuration.md) |

Before step 1 starts, Benjamin says this goal starts: it is seeded only
([the brief matches](../../explorations/agent-metrics/decisions/2026-12-03-the-brief-matches.md)).
