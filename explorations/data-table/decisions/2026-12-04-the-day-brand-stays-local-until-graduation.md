---
type: Decision
title: "The calendar day's brand stays local to the experiment; the foundation package is asked about at graduation"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Local brand now, decide at graduation"
  - "Brand CalendarDay in @beep/schema now"
  - "No brand"
recommended: "Local brand now, decide at graduation"
answer: "Local brand now, decide at graduation"
---

Question: should the calendar day be a branded type? `CalendarDay` in `@beep/schema` decodes to a plain string, so
the types cannot tell a date from any other text: a SKU's schema could be named a Date value type and compile, and
a date column could not offer Min and Max at the type level.

Answer: the experiment carries its own branded `Day` and changes nothing in `@beep/schema`. Whether the brand moves
into the foundation package is asked with the package placement, when the experiment ends.

Rationale: the brand closes the hole where the table needs it, and a field of the catalog's own date schemas still
derives as Date, by its identifier. A change to a foundation type reaches every place that passes a plain string
for a day; it is decided with what five slices taught, not before the first. Rejected: branding `CalendarDay` now,
in a pull request of its own; no brand, which leaves a wrong value type on a date column to be caught at run time
as a mismatch cell. Known cost until then: the catalog's `IsoDate` cannot itself be named a Date value type.

Reverse: `Day` is replaced by the foundation type once it carries the brand.
