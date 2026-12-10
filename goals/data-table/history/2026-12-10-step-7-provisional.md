---
type: History
title: "Step 7: provisional rules and known faults settled"
date: 2026-12-10
---

# Step 7: provisional rules and known faults settled

Checked all 11 "Built as provisional" rules and 6 "Known and not yet fixed" faults from
`explorations/data-table/BRIEF.md` against People, Result, and Match:

- **9 provisional rules met and decided** (delegated to the orchestrator while Benjamin is away, recorded with
  `chose: orchestrator` and `asked: delegated` in `explorations/data-table/decisions/2026-12-10-*.md`), and their 4
  remaining `PROVISIONAL` code comments removed.
- **2 provisional rules not met** (nested value drawing; missing required value on schema-typed non-optional rows).
- **3 known faults met and fixed with tests** in `@inventory/data-table`:
  - `heldInRoom` skips hidden columns so a hidden pinned column is never released or named in the let-go note.
  - `useResizeOf` and `resizeInRoom` compute `widthRange` on the drawn (`heldInRoom`) view so a let-go column resizes
    by normal steps while preserving its stored pin.
  - `moveColumn` splices the moved column past the nearest shown column so hidden columns keep their relative order
    with the passed column.
- **3 known faults not met** (sidebar 256 px room matches `AppShell`; no money column; read-only lists never enter the
  edit undo chain).
