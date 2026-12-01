---
type: Decision
title: "A match's Activity line with no recorded name keeps its sentence, and the member record names who did it"
date: 2026-11-30
state: answered
---

**Decision:** `DraftRows` writes a "Matched a column" Activity line for each match. A match recorded before names were
saved at the press, or from a session with no name, carries no name. What its line says, and who the line names.

**Answer:** The same sentence as any match: the field, its column and the file, and what the match took back
("SKU reads column B "Code" in items.csv; took back 2 accepted proposals"). Who did it is the line's name: the member
record's name when the line is written, or "A former member" when the record holds none. I chose; the agent
recommended the same.

**Why:** every match reads alike in Activity, and only who did it differs. Rejected: a shorter sentence that names no
one ("SKU was matched again", "The column of SKU was cleared"), which drops the column and the file the person needs.

**Where:** `matchedLine` in `packages/catalog/domain/src/Draft/ImportActivity.rules.ts` and the names `DraftRowsLive`
reads from the member record (`SessionLookup`), for catalog-07 lane 2.
