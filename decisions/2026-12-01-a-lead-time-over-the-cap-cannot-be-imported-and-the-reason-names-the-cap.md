---
type: Decision
title: "A vendor lead time over the stored cap cannot be imported, and the reason names the cap"
date: 2026-12-01
state: answered
---

**Decision:** The review checks a vendor lead time only as a whole number of days, 0 or more, and builds the vendor with checks off, so a lead time above the stored cap (`Count`) reads Ready and the stored schema refuses the item after Confirm. Which outcome such a row gets. Held by the package quality loop (catalog-domain), shortlist round 1 ([shortlist](../goals/package-quality-loop/shortlist.md)).

**Answer:** Cannot import, with a reason naming the column, the value and the cap. The row is in the left-out download, and the totals add up before Confirm. I chose; the agent recommended the same.

**Why:** A row that cannot be stored as written is counted there in review, never discovered after Confirm. Rejected: Needs a decision with the cell open; leave as is.

**Where:** `readVendors` in `packages/catalog/domain/src/Review/CellReading.rules.ts:302-316`, on `main` at 16b14fe6. Not built yet.
