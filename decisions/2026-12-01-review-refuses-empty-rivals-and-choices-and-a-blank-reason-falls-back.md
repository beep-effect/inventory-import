---
type: Decision
title: "Review refuses empty rivals and choices, and a blank reason falls back to a word"
date: 2026-12-01
state: answered
---

**Decision:** 4 findings in the review schema, for example ReviewRegion.schema.ts:555. A problem with an empty rivals list makes the row Ready without a word, so a row that may be wrong is auto-accepted, and an empty choices list draws a picker with no answers. An empty left-out reason or empty help text puts an empty Reason cell in the left-out download (words.ts:67, ReviewRegion.schema.ts:106). The 25-word limit on a Why is documented but not enforced (:333). Which rules? Held by the package quality loop; shortlist round 2 ([shortlist](../goals/package-quality-loop/shortlist.md), "Empty values").

**Answer:** Refuse empty lists, blank is absent. Empty rivals or choices are refused. A blank reason or help text falls back to the status word or the kind's label, so no Reason cell is empty. A Why's 25 words become a display cap, so a model's 26-word evidence never holds a row back. I chose; the agent recommended the same.

**Why:** A row that could be wrong never turns Ready silently, and no Reason cell in the left-out download is empty; a model's long Why never holds a row back. Rejected: Refuse all of them (Blank reasons and help are refused too, and a Why over 25 words is refused, which holds rows back over wording); Leave as is (Rows can still turn Ready silently, and Reason cells can be empty).

**Where:** `packages/review/src/ReviewRegion.schema.ts:555-569`, `packages/review/src/internal/draft/words.ts:67`, `packages/review/src/ReviewRegion.schema.ts:106-113`, `packages/review/src/ReviewRegion.schema.ts:333-345`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
