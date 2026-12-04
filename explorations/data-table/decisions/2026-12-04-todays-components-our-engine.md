---
type: Decision
title: "The new table is drawn with today's table's components, over the engine of our own"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Today's components, our engine"
  - "Derive onto today's table"
  - "Keep slice 2's controls"
recommended: "Today's components, our engine"
answer: "Today's components, our engine"
---

Question: how does the new table come to look the same as today's table while it adds typed filters, cells,
rendering options and aggregation? On seeing slice 2, Benjamin wrote: "This looks like a degradation & loss of
features compared to our original data-table. Where are the faceted filters." "It also isn't using canonical shadcn
components." "It should look the same, have more features, more specific filters, table cells, rendering options.
It should support aggregation & more. Just like how I originally defined the datatypes." Slice 2 had drawn its own
filter popup, chips and sort popover from `@inventory/ui`'s smaller parts (a native select, a checkbox list, plain
inputs), and had none of today's quick faceted filters, view options, pinned column, phone cards or address state.
Today's components (`packages/foundation/ui-system/ui/src/components/data-table`) take a TanStack table and column
as props.

Answer: today's components, our engine. Each of today's compositions is carried into the experiment with its
TanStack props replaced by the typed query and the resolved column: the faceted filter with its counts and badges,
the date filter on the calendar, the range filter on the slider, the filter menu, the sort list, the column
header's menu, the view options, the toolbar, the cards and the skeleton. The markup and classes are the same, so
the table looks the same; the data type picks the filter, the cell, the format and the totals. Slice 2's own
popup, native selects and chips are replaced. "I chose; the agent recommended the same."

Rationale: nothing today's table does is lost, and [a core of our own](2026-12-04-a-core-of-our-own-in-atoms.md)
and [our own interpreter](2026-12-04-the-ports-tree-with-our-own-interpreter.md) stand, so a cell's value stays
typed and groups and totals come from the port's query. Rejected: deriving TanStack's column definitions onto
today's table as it is (parity at once, but a value is untyped at TanStack's edge and two of the day's answers are
reversed); keeping slice 2's controls and adding to them slice by slice (the table looks different from today's
until the end).

The agent's reading, to be corrected if wrong: where [Signalt's interactions](2026-12-04-house-style-signalts-interactions.md)
and today's table differ on a control today's table has, today's is kept; what Signalt adds that today's table
lacks (a totals row, coverage under a heading) is still added. Parity with today's table is checked feature by
feature before a slice is called done.

Reverse: a new decision that names the other engine or other controls; the carried components are files of the
experiment, replaced one by one.
