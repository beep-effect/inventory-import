---
type: Decision
title: "A confirm's or take-back's line names a person removed before it was written as \"A former member\""
date: 2026-11-30
state: answered
---

**Decision:** Under Q6 the `ImportBatches` projection reads the member's name from the member record when it writes a
confirm's or a take-back's line (catalog-17). A person removed from the organization between pressing and the line
being written has no name in the record. What the Activity line and the Result step show for them.

**Answer:** "A former member". The name columns stay required. I chose; the agent recommended the same.

**Why:** it is true and needs nothing beyond the member record. Rejected: reading a last-known name from the removed
member's record, which the people work of move 6 may erase; and making the columns optional with "Unknown", which says
less than the truth.

**Where:** catalog-17 (`goals/alchemy-domain-uptake/INVENTORY.md`), `ImportBatches` and `ImportBatchStore`.
