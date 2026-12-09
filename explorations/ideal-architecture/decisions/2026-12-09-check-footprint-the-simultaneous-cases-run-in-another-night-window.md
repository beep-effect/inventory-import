---
type: Decision
title: "The simultaneous cases the December 9 window skipped run in another night window"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Another night window"
  - "Run them on tbk-worker"
  - "Record as not measured"
recommended: "Another night window"
answer: "Another night window"
decides: goals/check-footprint#13
---

On December 9 the window ran one heavy command at a time, as I had restated that night, so it skipped four checks
and two pushes at once and the pairs of pushes at once, before and after the change. In its serial runs available
memory never went under 57 GiB, with 15 GiB of swap already in use by other sessions before it began.

I chose to run those cases on the workstation in another 1 to 4 a.m. Central window, with other sessions' checks
held for those hours. The agent recommended the same. Outside that window the workstation stays CI-only.

Turned down:

- **Run them on tbk-worker.** A different host, so the memory and swap lines would not be the workstation's.
- **Record as not measured.** It drops acceptance cases from the goal.
