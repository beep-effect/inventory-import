---
type: Decision
title: "The review screen applies all 9 fixes, saving quietly where storage is off"
date: 2026-12-01
state: answered
---

**Decision:** 9 findings in the review screen's own behaviour (@inventory/review), for example SavedProgress.hook.ts:43. In a private window, or with storage off, saving progress crashes instead of quietly not saving, and a blocked open from a second tab hangs the resume forever. A cancelled save can still write back a file the person dropped. A stale save failure shows 'file not kept' beside a replacement file (:207). A column or spelling named '__proto__' drops a cell write or picks the wrong facet label (standing.ts:191, ReviewRegion.atoms.ts:307). Focus moves and grid redraws run after the region unmounts. Apply? Held by the package quality loop; shortlist round 4 ([shortlist](../goals/package-quality-loop/shortlist.md), "Review screen").

**Answer:** Apply all 9. One pull request to @inventory/review. Saving fails quietly where storage is off, a cancelled write is aborted, only the current save's failure is shown, keys go in a HashMap, and pending frames are cancelled on unmount. I chose; the agent recommended the same.

**Why:** A private window or a second tab never crashes or hangs the review, and a dropped file is never written back. Rejected: Only the 7 person-visible (Leave the abort-on-cancel and grid-frame fixes); Decide one by one (Each of the 9 comes back as its own question).

**Where:** `packages/review/src/SavedProgress.hook.ts:40-47`, `packages/review/src/SavedProgress.hook.ts:43-44`, `packages/review/src/SavedProgress.hook.ts:207-216`, `packages/review/src/internal/draft/standing.ts:191`, `packages/review/src/ReviewRegion.atoms.ts:307`, `packages/review/src/ReviewRegion.atoms.ts:307`, `packages/review/src/internal/atoms/regionTable.ts:194-207`, `packages/review/src/SavedProgress.hook.ts:59-65`, `packages/review/src/internal/ReviewGrid.atoms.ts:454`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
