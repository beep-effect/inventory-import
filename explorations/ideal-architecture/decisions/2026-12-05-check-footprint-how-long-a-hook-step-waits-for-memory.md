---
type: Decision
title: "A pre-push hook step waits at most ten minutes for memory"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the 10-minute cap"
  - "Wait until memory returns"
  - "Cap, plus pass the floor"
recommended: "Keep the 10-minute cap"
answer: "Keep the 10-minute cap"
decides: goals/check-footprint#5
---

I chose that a step of the pre-push hook waits at most ten minutes for memory, then starts and says so. The agent
recommended the same.

A check started on the workstation waits under the memory floor until memory returns, as
[the decision that a check waits only when memory is short](2026-12-04-check-footprint-may-a-check-wait-for-memory.md)
says. A hook step runs with `CI=true` and only the variables the push gives it. It is told apart by the push's run
file and held by the workstation's floor, but like every run that sees `CI=true` it waits at most ten minutes. This
is a bounded exception for hook steps: a push never hangs without end while memory stays short. It replaces nothing
of the earlier decision.

Turned down: waiting until memory returns, which could hold a push for as long as memory stays short; and passing
a floor named in `BEEP_MEMORY_FLOOR_GIB` through to the steps as well, which needs the step environment's allowlist
changed and was not wanted now. A hook step is held by the workstation's 24 GiB.
