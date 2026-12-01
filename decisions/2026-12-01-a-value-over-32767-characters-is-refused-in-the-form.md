---
type: Decision
title: "A value over 32,767 characters is refused in the review's form"
date: 2026-12-01
state: answered
---

**Decision:** Typing a value, choosing a group value and a picker's choice accept any length, but the decision they write is capped at 32,767 characters (`CellText`, the spreadsheet cell limit), so a longer value throws during the press and the edit fails without a word. What happens to a value over the limit. Held by the package quality loop (review, three findings), shortlist round 1 ([shortlist](../goals/package-quality-loop/shortlist.md)).

**Answer:** Refuse in the form: the cell says it holds at most 32,767 characters and keeps the draft, and a choice over the limit is never offered as a button. I chose; the agent recommended the same.

**Why:** No spreadsheet cell holds more, so no real file loses anything, and the person is told instead of the press failing silently. Rejected: offer a shortened value; leave as is.

**Where:** `packages/review/src/ReviewDraft.rules.ts:214` and `:218` (`chooseGroup`, `edit`), `packages/review/src/ReviewRegion.schema.ts:474` (`Choice.value`), on `main` at 16b14fe6. Not built yet.
