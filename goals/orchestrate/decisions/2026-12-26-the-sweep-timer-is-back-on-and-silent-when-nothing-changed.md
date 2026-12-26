---
type: Decision
title: "The sweep timer is back on, and silent when nothing changed"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "A named pull request sweep"
  - "Fill empty lanes unasked"
  - "No question when advice is \"stop\""
  - "Sweep timer back on"
recommended: "Sweep timer back on"
answer: "Sweep timer back on"
supersedes:
  - "goals/orchestrate/decisions/2026-12-26-the-tell-reaches-the-helper-and-only-its-timer-runs#the half-hour sweep timer stays off"
---

# The sweep timer is back on, and silent when nothing changed

**Question.** Which rules should I add to the orchestrator and closeout skills in beep-effect and inventory-import? Pick
all that apply. Each comes from something you keep typing by hand.

**Answer.** Benjamin picked all four options, and the agent had recommended all four. This file records "Sweep timer
back on": after pull request #2443, and silent when nothing changed. He gave it at 04:30 UTC on 2026-12-26, after the
answer in #2443 that left this timer off.

**What follows.**

- `orchestrator sweep --deliver` sends nothing while the sweep says what the last one sent said, to the same thread of
  the same generation.
- It sends an unchanged sweep when the holder's lease would lapse before the next sweep or within five minutes after it.
  The agent added this. A holder renews when something wakes it, so without it a quiet hour would let the lease lapse
  and start a successor beside a holder that is still there.
- [A lapsed lease starts a successor](2026-12-09-a-lapsed-lease-starts-a-successor-thread.md) again.
- The timer is turned on in DankStation's primary clone with `orchestrator timer install` once this is on `main`.

**Rationale.** With the timer off nothing filled the role after its lease lapsed, and Benjamin did the routing by hand.
The silence answers why it was turned off: each half-hour report woke a large thread.

**Reverse.** `systemctl --user disable --now beep-orchestrator-sweep.timer`, and a new decision.
