---
type: Decision
title: "agent-threads stops and its recording is paused"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-threads
options:
  - "Stop work, pause recording"
  - "Finish privacy, then stop"
  - "Stop work, keep recording"
  - "Do not drop this goal"
recommended: "Stop work, pause recording"
answer: "Stop work, pause recording"
---

# agent-threads stops and its recording is paused

## Question

If [agent-threads](../../../goals/agent-threads/SPEC.md) is dropped, how should it stop?

## Answer

Benjamin chose "Stop work, pause recording"; the agent recommended the same (dialog, 2026-12-29). The goal itself is
dropped by [the decision on the goal set](../../ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md).

- The session stops and its unfinished branch is kept.
- The recording on this workstation is turned off. Its timer is off since 2026-12-29T08:32Z.
- Stored records stay untouched.

The question called the recording hourly. The timer was in fact daily.

## Rationale

The version that was recording is older and lacks the privacy rules Benjamin chose. The recording can be turned on again.

## Rejected

- "Finish privacy, then stop"
- "Stop work, keep recording"
- "Do not drop this goal"

## Reversing it

A new answered decision that takes the goal up again. The timer can then be turned on again.
