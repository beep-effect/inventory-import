---
type: Decision
title: "Keep or replace shows each changed field as Items holds it beside the file's value"
date: 2026-12-01
state: answered
---

**Decision:** A row whose SKU is already in Items with other values asks "Keep or replace". Its question named only the
fields ("SKU SHH-9574 is already there with other values (Name)"), and the Keep-or-replace dialog had only its two
buttons, so the person chose between values they could not see. #660 says a refused confirm's items as "Name is “…” in
Items, “…” in this file". The question and the dialog should show the same, read from what the review already compares
against (the row's stored differences), with no second fetch. The dialog is drawn by `@inventory/review`, which draws
only a title and the choice buttons, each with a note after its label. How should the dialog show the values?

**Answer:** Each button names its own side's values, at most three fields, then "and N more". Benjamin delegated this
decision to the orchestrator (night of 2026-12-01); the orchestrator chose that, the recommendation, and added the
three-field limit.

- The row's question names every field that differs, in #660's line shape: "SKU SHH-9574 is already there with other
  values: Name is “Oak Foam Insert, edited” in Items, “Oak Foam Insert XL” in this file. Keep the stored item, or
  replace it with this row." Several fields are joined with "; ". The question and #660's alert share one line,
  `differenceLine`.
- Keep reads "Keep the stored item, Name “Oak Foam Insert, edited”", and Replace reads "Replace it with this row, Name
  “Oak Foam Insert XL”". A button names at most three fields, then "and N more" ("…; Category “components” and 2
  more"), so a button never turns into a paragraph. This is the same rule as #660's "and 1 other".

**Why:**
- The person sees what a replace writes over before choosing, on the button that does it.
- The row's question beside the button always says every field in full.
- It is built in `@inventory/catalog-web` and `@inventory/catalog-domain` only.

Rejected:
- Both buttons carry the whole "in Items, in this file" line. The same text would appear twice.
- Leave the dialog as it is until ui-grammar step 10. The dialog would go on showing no values tonight.

If ui-grammar later puts a real values line inside the dialog (`@inventory/review`), the button notes can shrink back
to the answer alone.

**Where:** `packages/catalog/domain/src/Review/Review.rules.ts` (`differenceLine`, the changed problem's message),
`packages/catalog/domain/src/Review/CellReading.rules.ts` (`compared`),
`packages/catalog/web/src/ImportReview.rules.ts` (`sideNote`, `choicesFor`, `toRegionProblem`) and
`packages/catalog/web/src/Review/ReplacedItems.rules.ts`.
