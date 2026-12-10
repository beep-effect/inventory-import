---
type: History
title: "Step 7: provisional rules and known faults settled"
description: "Audit of the brief's eleven provisional rules and six known faults against People, Result, and Match: nine delegated decisions, three fixes with tests, and five not-met items."
date: 2026-12-10
---

# Step 7: provisional rules and known faults settled

Checked all 11 "Built as provisional" rules and 6 "Known and not yet fixed" faults from
`explorations/data-table/BRIEF.md` against People, Result, and Match:

- **Provisional 1 (text `<`/`>` uses sort's collator):** met by People, Result, and Match — [decision](../../../explorations/data-table/decisions/2026-12-10-text-filter-orderings-use-the-sorts-collator.md).
- **Provisional 2 (facet drops only pure-property conditions):** met by People, Result, and Match — [decision](../../../explorations/data-table/decisions/2026-12-10-only-a-pure-property-condition-is-a-facets-own-choice.md).
- **Provisional 3 (nested value drawing):** not met — none of `PeopleRow`, `ResultRow`, or `MatchRow` has a nested or list property.
- **Provisional 4 (definition-pinned column offers no Pin/Unpin/Move):** met by People (`name`, `email`) — [decision](../../../explorations/data-table/decisions/2026-12-10-a-definition-pinned-column-stays-fixed.md).
- **Provisional 5 (overscan of 10 rows each side):** met by Result and People (>500 rows) — [decision](../../../explorations/data-table/decisions/2026-12-10-windowed-tables-draw-ten-rows-past-the-view-each-side.md).
- **Provisional 6 (heading sort replaces unless column is in sort, R19):** met by People, Result, and Match — [decision](../../../explorations/data-table/decisions/2026-12-10-a-headings-sort-replaces-the-sort-unless-the-column-is-in-it.md).
- **Provisional 7 ("is any of" on listed only; "is not set" on blankable only, R20/R21):** met by People, Result, and Match — [decision](../../../explorations/data-table/decisions/2026-12-10-is-any-of-only-on-listed-and-is-not-set-only-where-blank.md).
- **Provisional 8 (no text conditions on listed properties, R29):** met by People (`role`), Result (`status`), and Match (`how`) — [decision](../../../explorations/data-table/decisions/2026-12-10-text-conditions-are-not-offered-on-listed-properties.md).
- **Provisional 9 (`aria-sort` on first sort key only):** met by People, Result, and Match — [decision](../../../explorations/data-table/decisions/2026-12-10-aria-sort-sits-on-the-first-sort-keys-heading-only.md).
- **Provisional 10 (range needs both ends):** met by People (`joined`) and Result (`row`) — [decision](../../../explorations/data-table/decisions/2026-12-10-a-range-filter-requires-both-ends.md).
- **Provisional 11 (missing required value reads "Missing, and it is required"):** not met — `PeopleRow`, `ResultRow`, and `MatchRow` are schema-typed with non-optional required fields, so valid rows cannot lack a required value; fallback wording kept unratified.
- **Fault 1 (let-go column resize handle range):** met by People, Result, and Match — fixed in `HeldTable.component.tsx` and `TableView.rules.ts` (`resizeInRoom`) with test in `TableView.test.ts`.
- **Fault 2 (hidden held column named when pins are let go):** met by People (`email` pinned and hideable) — fixed in `TableView.rules.ts` (`heldInRoom` skips hidden columns) with test in `TableView.test.ts`.
- **Fault 3 (room for pins measured 256 px short for absent sidebar):** not met — People, Result, and Match all render inside `AppShell`, which draws that sidebar, so `contentWidth` matches the real room.
- **Fault 4 (money total reads with four decimals):** not met — none of People, Result, or Match has a money column.
- **Fault 5 (move right across hidden columns reorders hidden columns relative to passed shown column):** met by People, Result, and Match — fixed in `TableView.rules.ts` (`moveColumn` splice move) with test in `TableView.test.ts`.
- **Fault 6 (undo chain same-value collision one revision on):** not met — People, Result, and Match are read-only and never enter the edit undo chain.
