---
type: Decision
title: "A timer on DankStation sends the sweep to whoever holds the role"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "A timer that sends to the holder"
  - "A T3 scheduled task re-created at handover"
  - "A GitHub Actions schedule writing a report"
recommended: "A timer that sends to the holder"
answer: "A timer that sends to the holder"
decides: goals/orchestrate#6
---

# A timer on DankStation sends the sweep to whoever holds the role

**Question.** What wakes the sweep (reds, conflicts, review threads, dead lanes) so it survives a handover? On
2026-12-09 it was a T3 scheduled task bound to one thread id.

**Answer.** A timer that sends to the holder. Benjamin chose it; the agent recommended the same.

**Rationale.** A systemd user timer on DankStation runs `bun run beep orchestrator sweep --deliver`, which reads the
record and posts the report to the holder's thread with the `t3 thread send` CLI. Nothing is rebound at a handover,
and a stand-in whose auto mode refuses sends cannot block it. There is no sweep while DankStation is off. Rejected: a
T3 scheduled task that the handover re-creates (a missed step leaves the sweep on the old thread, as on 2026-12-09),
and a GitHub Actions schedule writing a report (it runs with every machine off but cannot reach a T3 thread, so the
holder would still need a wake of its own).

**Reverse.** A new decision; step 6's timer is removed with `timer remove` and its replacement installed.
