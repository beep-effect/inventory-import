---
type: Decision
title: "A law replayed from the remote cache on main counts as the hosted proof that it passes"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Count the replay"
  - "Force a fresh run"
recommended: "Count the replay"
answer: "Count the replay"
decides: goals/effect-process-exits#5
---

Answered 2026-12-09 by the orchestrating session, to which Benjamin delegated the goal's decisions: "Count the
replay", the recommended option.

On `main` at `f2e34a891`, CI's root laws job replayed `process-exits:check OK` from the remote cache. The task's
inputs in `packages/tooling/tool/cli/turbo.json` include every tracked code file, so a hit means a run of the law
over the same files passed. A forced run would spend a CI job to repeat the same answer, and this machine runs no
local checks.
