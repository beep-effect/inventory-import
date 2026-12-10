---
type: Decision
title: "The calendar day's brand moves into @beep/schema"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Into @beep/schema"
  - "Stays in the table's schemas"
recommended: "Into @beep/schema"
answer: "Into @beep/schema"
governs:
  - scratchpad/experiments/data-table/kit/CatalogValueTypes.data.ts
---

Question: the experiment carries its own branded `Day`, and
[the earlier decision](2026-12-04-the-day-brand-stays-local-until-graduation.md) held whether the brand moves into
`@beep/schema` until graduation. Now that the table graduates into a schemas package, where does it live?

Answer: `CalendarDay` in `@beep/schema` carries the brand, in its own step of the first goal; the table's schemas
package imports it, and the places that pass a plain string for a day are fixed in that step. "I chose; the agent
recommended the same."

Rationale: one branded day for the repository, and the catalog's day fields can then be named Date value types,
closing the known cost the earlier decision recorded. Rejected: keeping the brand in the table's schemas package,
where a second package needing a branded day defines its own.

Reverse: a new decision keeping the brand local; the table's schemas package then defines `Day` again.
