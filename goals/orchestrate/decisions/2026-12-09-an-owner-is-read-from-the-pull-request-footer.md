---
type: Decision
title: "The owner of a pull request is read from its provenance footer, and the register holds the rest"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "The PR footer, plus the register"
  - "Every owner registers in the record"
recommended: "The PR footer, plus the register"
answer: "The PR footer, plus the register"
decides: goals/orchestrate#4
---

# The owner of a pull request is read from its provenance footer, and the register holds the rest

**Question.** How does the orchestrator find which session owns a pull request when it routes a red check, a
conflict or a review thread?

**Answer.** The PR footer, plus the register. Benjamin chose it; the agent recommended the same.

**Rationale.** `bun run beep pr open` already stamps every pull request with its owning session (T3 thread, Claude or
Codex session, model). The router reads that footer; the register in the role record holds only the units no pull
request names (a lane before its pull request, a child task, a timer). One source for each fact. Rejected: every
owner writing a row when it starts, as beep-effect's presence rows do (it duplicates the footer and goes stale
whenever a session forgets).

**Reverse.** A new decision; step 4's `route` would read the new source first.
