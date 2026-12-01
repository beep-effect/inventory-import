---
type: Decision
title: "The 137 vendored-kit findings go to beep-effect as one pull request per package"
date: 2026-12-01
state: answered
---

**Decision:** 137 confirmed findings in the four packages vendored from beep-effect (types 10, identity 39, utils 51, schema 37; 85 of them break a stated rule), listed in goals/package-quality-loop/beep-effect.md. For example, types TUnsafe.types.ts:30: an exported Any alias turns off type checking where @beep/utils uses it. None is edited here; fixes come back through bun run beep vendor sync. What should happen with them? Held by the package quality loop; shortlist round 7 ([shortlist](../../../goals/package-quality-loop/shortlist.md), "beep-effect").

**Answer:** One PR per package. Four pull requests in beep-effect, the 85 rule-breaking findings first, then synced back with bun run beep vendor sync. I chose; the agent recommended the same.

**Why:** The kit is fixed at its source, the 85 rule-breaking findings first, and comes back here through bun run beep vendor sync, never edited in this repository. Rejected: Issues only (One beep-effect issue per package listing its findings, fixed later); Leave them (The list stays in beep-effect.md).

**Where:** the kit list in `goals/package-quality-loop/beep-effect.md`. Not started yet.
