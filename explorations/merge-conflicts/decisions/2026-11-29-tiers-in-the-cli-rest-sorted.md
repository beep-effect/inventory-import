---
type: Decision
title: "A law's tier is declared in the CLI; scripts and turbo tasks are kept in name order"
date: 2026-11-29
state: answered
reversal: "Write the three lists back into package.json's check, check:full and check:ci."
superseded_by:
  - "explorations/merge-conflicts/decisions/2026-11-29-no-law-registry#registry"
---

Question: what changes in the root registries. `package.json` conflicted 15 times and `turbo.json` 4: `check`,
`check:full` and `check:ci` each name all 41 laws on one line of about 850 characters, and new scripts and tasks are
appended at the end.

Answer: `check` becomes `beep check run --tier loop`; ~~the tier a law belongs to is declared in the CLI's own
registry of laws, one law a line in name order~~ (superseded by
[no registry of laws](2026-11-29-no-law-registry.md): the tiers are a table in the CLI, and the root tasks are read
from `turbo.json`). `package.json` scripts and `turbo.json` tasks are kept in name order by a law.
"I chose; the agent recommended the same."

Rationale: two new laws land on different lines, and it fits the direction of the goal `commands-only` (pull request
160), which moves scripts out of `package.json`. Rejected: sorting only (two branches that each add a law still
conflict on the three lines), and a law that declares itself in its own file (`turbo.json` becomes a generated file
GitHub cannot merge, or the tasks leave turbo's cache).
