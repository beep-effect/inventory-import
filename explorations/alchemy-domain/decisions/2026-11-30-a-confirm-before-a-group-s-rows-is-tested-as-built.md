---
type: Decision
title: "A Confirm pressed before a group's decision reaches the rows is tested as built: the wait for DraftRows covers a group"
date: 2026-11-30
state: answered
governs:
  - apps/inventory/test/server/ConfirmBehind.slow.test.ts
---

**Decision:** tests-19 left one case unbuilt. A Confirm is pressed after a group's decision (an accept or keep for
every similar row) is recorded, but before `DraftRows` has written it to the rows. The choices were:
- test it as built, relying on the confirm's existing wait for `DraftRows`;
- add a separate wait for the group's decision in the press;
- drop the case.

**Answer:** test it as built. I chose; the agent recommended the same.

**Why:** the header of `DraftRows.projection.ts` says it records the import's place only once both `GroupCounted` and
`GroupDecided` are written. If so, the confirm's wait for `DraftRows` at the press's receipt already waits for a group's
rows, and a second wait would be more code with the same result for the person. Nothing has tested that header yet. A
slow test like `ConfirmBehind.slow`, with the group's write held back, tests it. If that test shows a Confirm building
its plan before the group's rows exist, the case comes back to me. It is not built around.

**Where:** tests-19 (`goals/alchemy-domain-uptake/INVENTORY.md`),
`packages/catalog/domain/src/Draft/DraftRows.projection.ts`, `apps/inventory/test/server/ConfirmBehind.slow.test.ts`.
