---
type: Decision
title: "The tell steers a busy owner through the T3 CLI"
date: 2026-12-11
state: answered
decides: goals/back-pressure#5
chose: orchestrator
asked: delegated
options:
  - "Steer in the T3 CLI"
  - "Another route that steers"
  - "Keep queued delivery"
recommended: "Steer in the T3 CLI"
answer: "Steer in the T3 CLI"
---

# The tell steers a busy owner through the T3 CLI

On #1712 the tell sent each red job to its owner, and `t3 thread send` took each message. But the CLI always queued:
each message became a new turn behind the owner's turn, and that turn never ended. Eight turns sat queued (runs 380 to
387) behind run 369, and the owner read none of them
([history](../../../goals/back-pressure/history/2026-12-11-step-5-busy-owner.md)). The T3 tool's own
`t3_thread_send` steers a running turn, and a message sent that way did reach the owner inside run 369.

Three routes were offered:

- **Steer in the T3 CLI.** Add a steer mode to the T3 fork's `t3 thread send`. The tell stays on its one way of
  reaching an owner.
- **Another route that steers.** Send from the timer through T3's MCP or HTTP API. The CLI is unchanged, but there
  are now two ways of sending to maintain.
- **Keep queued delivery.** Change nothing. Owners in long turns keep missing the tell.

The agent recommended steering in the T3 CLI. The orchestrator chose it, deciding for Benjamin while he is away.

The fork gains `t3 thread send --steer`, which sends with the mode `t3_thread_send` uses by default: a busy thread gets
the message inside its running turn, and an idle one starts a turn. The tell passes `--steer` only when the installed
CLI's `thread send --help` lists it. With an older build it queues as before. The sweep's report to the holder still
queues.

The installed T3 Code app is not rebuilt, installed or replaced: every session runs inside it, so the swap waits for
Benjamin's return. Until then the installed CLI has no `--steer`, and the tell keeps queuing.
