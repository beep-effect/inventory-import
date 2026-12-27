---
type: Decision
title: "A missing learnt file stops the capture"
date: 2026-12-26
state: answered
chose: orchestrator
asked: delegated
options:
  - "Stop until a flag says to begin anew"
  - "Warn and go on by what is on the machine"
recommended: "Stop until a flag says to begin anew"
answer: "Stop until a flag says to begin anew"
decides: goals/agent-threads#7
governs:
  - packages/tooling/tool/agent-record/src/OwnCapture.task.ts
  - packages/tooling/tool/agent-record/src/Learnt.task.ts
---

# A missing learnt file stops the capture

**Question.** `learnt.json` keeps what earlier runs learnt about the owners of threads. Folders and transcripts that are gone
are known from there alone. What does a run do when threads were captured before and the file is missing?

**Answer.** It stops and captures nothing, as it does for a damaged file. `agents capture --learn-anew` begins again without
it. The orchestrator settled this after a review, and Benjamin has not confirmed it yet.

**Rationale.** It follows from Benjamin's rule that a thread whose owner is not certain is held back. In the review a client's
session was captured by a run that had only warned.

**What follows.** Threads count as captured before when `ledger.json`, `captured.json` or `learnt.previous.json`
stands, or a run in `outbox/` or `sent/`. The first run after this update needs the flag once on a machine that captured before. The timer never gives
it, so that run is made by hand. Each save keeps the version before it as `learnt.previous.json`.
