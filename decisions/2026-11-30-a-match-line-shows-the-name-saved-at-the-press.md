---
type: Decision
title: "A match's Activity line shows the matcher's name as it was saved at the press"
date: 2026-11-30
state: answered
---

**Decision:** A match records the matcher's name when it is pressed (#407), and Review reads that name for the same
change (`ImportReview.namesByChange`). A confirm's and a take-back's lines read the member record when they are
written (Q6). Which name a match's "Matched a column" Activity line shows.

**Answer:** The name saved at the press, the one Review shows for the same change. I chose; the agent recommended the
same.

**Why:** Activity and Review then name the same person the same way for one match. Rejected: the member record's name
when the line is written, as `ImportBatches` reads it for a confirm and a take-back, which could show a name the
Review screen does not. The member record is read only for a match that saved no name.

**Where:** `matchedLineOf` in `packages/catalog/domain/src/Draft/DraftRows.projection.ts`, written to D1 by
`DraftStore.adapter.ts`, for catalog-07 lane 2.
