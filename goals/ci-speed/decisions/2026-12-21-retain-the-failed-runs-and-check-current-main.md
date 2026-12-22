---
type: Decision
title: Retain the failed runs and check current main
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options: ["Accept the documented historical gap only", "Keep the original criterion"]
recommended: "Accept the documented historical gap only"
answer: "Accept the documented historical gap only"
---

I accept only the historical gap in the requirement that `bun run check:full` pass at every
commit of this goal. The agent recommended the same. Keep the three failed November 29 pushes
visible in the [plan](../PLAN.md). A current pass cannot establish that those commits passed.

Before closing, require `bun run check:full` to pass on current main and verify that the
[engineering standard](../../../docs/standards/engineering.md) describes the work CI runs.
The median of 380 seconds meets the separate 420-second target.
