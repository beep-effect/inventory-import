---
type: Decision
title: "A second start-up budget, on `laws --help`: 840 ms of processor time"
date: 2026-12-01
state: answered
governs:
  - packages/tooling/tool/cli/test/Startup.test.ts
---

**Decision:** The CLI's start-up was held to one budget, on `--version` alone (700 ms of processor time,
`test/Startup.test.ts`), and since #546 that start loads no command, so the budget no longer measures a start that
does work. Every package's check, and the root check's sixty-odd `laws` commands, start a real group. Since this
change a call loads only the group its first word names (`src/Groups.command.ts`). Which command holds the second
budget, and how large is it?

**Answer:** `beep laws --help`, at 840 ms of processor time. Benjamin delegated this decision to the orchestrator
(night of 2026-12-01). The orchestrator asked for a second budget on a real command, set from new measurements with
the first budget's 3.6× margin in processor time.

**Why:**
- `laws` is the group the checks start most often. `--help` loads the group and the repository and runs no rule, so
  the time is the start alone, not the size of the source tree.
- Measured on 2026-12-01, five starts on an idle machine: 224 to 232 ms of processor time with the group loaded
  alone, against 290 to 307 ms for the whole tree as before. 3.6 × 232 = 835, rounded up to 840.
- The budget is in processor time, as the first one is, because the clock measures a busy runner as much as the CLI.

Rejected:
- A budget on a rule that reads the tree (`laws words`): it measures the source tree's size as well as the start, so it
  would grow with the repository.
- A tighter margin: a CI runner measured 705 ms where this machine measured about 330 ms, so anything much under 3.6×
  fails on a runner's slower cores.

What the budget does not hold: a `laws` call that loads the whole tree again stays within it (about 300 ms). What keeps
the groups apart is the table and `test/Groups.test.ts`, which holds the table's names equal to the root's groups.

**Where:** `packages/tooling/tool/cli/test/Startup.test.ts` (`lawsBudgetCpuMs`, with its note),
`packages/tooling/tool/cli/src/Groups.command.ts`, and `packages/tooling/tool/cli/src/Group.schema.ts`.
