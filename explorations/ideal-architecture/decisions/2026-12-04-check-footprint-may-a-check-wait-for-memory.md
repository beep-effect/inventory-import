---
type: Decision
title: "A check waits only when memory is short"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Wait only when memory is short"
  - "Narrow, never wait"
  - "Kernel limit only"
recommended: "Wait only when memory is short"
answer: "Wait only when memory is short"
decides: goals/check-footprint#5
---

I chose that a check run waits only when memory is short. The agent recommended the same. A run starts at once
unless the host's available memory is under a floor; then it prints that it is waiting and starts when memory
returns. How runs share the host's CPUs stays as I chose on 2026-12-03: they share the pool and none waits for CPU.

The floor is set from what [check-footprint](../../../goals/check-footprint/SPEC.md)'s first step measures a check
holds; 24 GiB was proposed for the workstation. Nothing is checked less: a run can start later.

Turned down: narrowing a run by available memory without ever waiting, since many runs at once can still exhaust
memory; and leaving it to a kernel limit on the agents' slice alone, which does not reach a check started from a
plain terminal.

The [audit](../../../goals/check-footprint/AUDIT.md), "Nothing bounds memory", holds what was read.
