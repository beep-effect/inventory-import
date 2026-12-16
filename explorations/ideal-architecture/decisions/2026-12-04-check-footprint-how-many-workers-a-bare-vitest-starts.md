---
type: Decision
title: "A bare Vitest run takes the budget file's worker count, else four"
date: 2026-12-04
state: superseded
chose: benjamin
asked: dialog
options:
  - "Budget file, else 4"
  - "Budget file, else half the CPUs"
  - "Always from the environment"
recommended: "Budget file, else 4"
answer: "Budget file, else 4"
decides: goals/check-footprint#4
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-04-check-footprint-a-bare-vitest-run-starts-four-workers"
---

I chose the default worker count of a `vitest run` that nothing else bounds: the host budget file's
`vitest_max_workers` when the file exists, and otherwise 4, capped at the CPU count less one. The agent recommended
the same. `VITEST_MAX_WORKERS` still overrides it, and GitHub's runner is left as it is.

A bare `vitest run` in a package starts 47 to 63 workers on my 64 CPUs today, outside the check runner and its
budget ([audit](../../../goals/check-footprint/AUDIT.md)). With this it starts 4.

Turned down: half the CPUs where no file exists (32 workers on a 64-CPU machine, most of today's load), and no
default at all.
