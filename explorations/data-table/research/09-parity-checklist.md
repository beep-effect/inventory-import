---
type: Research
title: "The parity checklist"
description: "Each of the rework plan's 70 parity rows and the critique's 12 missing rows, against the experiment after step C and its review: same, same with an addition, missing and why, removed by decision, or belonging to the Items goal."
---

# The parity checklist

The rework plan's parity checklist (70 rows) and the twelve rows its critique found missing, each against the
experiment at the end of build step C and the fixes after its review (`scratchpad/experiments/data-table`, branch
`data-table/slice-2-asked`, 2026-12-04). [Report 07](07-parity-with-todays-table.md) is the census these rows come from. "Seen" means it was looked
at in the scratch page at 1440x900 or 390x844 in step A, B or C; anything else is read from the source.

The states:

- **Same**: today's behaviour, carried.
- **Same, plus**: today's behaviour with something the experiment adds beside it.
- **Missing**: not there yet, with why.
- **Removed by decision**: a decision took it out.
- **Items goal**: it belongs to the goal that moves the Items page, not to the experiment.

## The plan's rows

| # | Feature | State | Note |
| --- | --- | --- | --- |
| 1 | Toolbar in two wrapping groups | Same | Seen A, C (search left; quick filters, Sort, Filter, View right). |
| 2 | Search box | Same | Seen A; `flex-1` on a phone seen C. The spinner never shows: the held source answers at once. |
| 3 | Search keys and 300 ms pause | Same | From the source (`TableSearch`, `BoxScope` imported). |
| 4 | Reset | Same | Seen A and C (shown with a filter on). |
| 5 | Count in the header line | Same | Seen: "37 of 155 items"; after review, Every type reads "40 rows", and "16 of 40 rows" with Array has any of cold. |
| 6 | Plain global filter input | Same | Covered by the search box, as today (no caller passes one). |
| 7 | Quick faceted filter | Same | Seen after review: Category lists its five values with no "Not set" (no row is blank); Every type's Boolean lists "Not set 8" (8 blank rows). |
| 8 | XCircle clears the filter in place | Same | From the source. |
| 9 | Counts beside each value | Same | Seen A and C. |
| 10 | Facet count scope | Same | Seen C: with "Struct is empty" on, Boolean's counts were Not set 8, false 0, true 0. |
| 11 | Boolean as a Yes/No facet | Same | Seen after review: Every type's Boolean quick filter reads "Not set 8", "Yes 11", "No 21"; the filter menu's value reads Yes, No. One set of words from the kit. |
| 12 | Number range on a slider | Same | Seen B. |
| 13 | Slider bounds and steps | Same | Seen B (0 to 4426). |
| 14 | Number as a box with its unit | Missing | No table of the experiment asks for one; the primitive is carried (`DataTableRangeFilter`). |
| 15 | Date filter on the calendar | Same, plus | On the checked Items definition, selecting January 1 and June 30, 2024 showed 8 items. Both months appeared in full on the filter button. |
| 16 | Text box as a quick filter | Missing | No table of the experiment names a text quick filter. |
| 17 | Date presets | Same, plus | None today. Plus, by [the median and relative dates come back](../decisions/2026-12-04-median-and-relative-dates-come-back.md): Last 7 days, Last 30 days, This month and This year in the calendar filter, kept relative in the address (seen in the second build: Last 30 days read "2 of 155 items" with the clock at 2025-12-06). |
| 18 | Filter menu trigger | Same | Seen B; a stand-in while it loads, seen C. |
| 19 | Filter menu heading | Same | Seen C ("No filters applied"). |
| 20 | One subgrid row per filter | Same | Seen B. |
| 21 | Join | Same | Seen B (Q8). |
| 22 | Field picker | Same | Seen C: all thirteen Every type columns offered. |
| 23 | Operators per variant | Same, plus | Seen C, one reading per type in NOTE.md. Plus: starts with, ends with on text; has any, all, none of on a list. |
| 24 | Text or number value, 300 ms pause | Same | From the source (`oneTimer`). |
| 25 | Between numbers | Same | Seen B. |
| 26 | Yes/no value | Same | From the source. |
| 27 | List value with counts | Same, plus | Seen B. Plus: the counts (today's client table lists none). |
| 28 | A day or a day range | Same | Seen B. After review a day applies on a Timestamp too (Added: picked Dec 31, 2025, the button reads 2025-12-31), read in the reader's zone (provisional). |
| 29 | "Is empty" status box | Same | From the source. |
| 30 | Remove and drag reorder | Same | From the source. |
| 31 | Add filter and Reset filters | Same | Seen B and C. |
| 32 | Filter keys | Same | From the source. |
| 33 | Sort menu trigger | Same | Seen B; stand-in seen C. |
| 34 | Sort heading | Same | Seen C on a phone ("No sorting applied"). |
| 35 | Sort rows | Same | Seen B. |
| 36 | Drag sort keys | Same | From the source. |
| 37 | Add sort, Reset sorting | Same, plus | Seen after review: the table opens on SKU ascending (aria-sort on SKU, no `sort` key), and Reset sorting returns to it. Plus: focus goes to the next Remove, or to Add sort after Reset. |
| 38 | Sort keys | Same | From the source. |
| 39 | Sort on a phone | Same | Seen C at 390x844: Sort in the toolbar above the cards, its menu opened. |
| 40 | Heading fills its cell | Same | Seen A. |
| 41 | Sort mark | Same | Seen A. |
| 42 | Heading menu Asc, Desc, Hide | Same | Seen C (Desc on Unit cost, Hide on SKU). |
| 43 | Heading sort goes first | Same | From the rule's tests. |
| 44 | Unit line under the label | Missing | No column names a unit; a number's label is at the end (seen). The value format's unit is step 12-13's. |
| 45 | Plain label when it can neither sort nor hide | Same | Seen C on the display-only Blanks heading. |
| 46 | aria-sort on the first key only | Same | Seen A. |
| 47 | View options | Same, plus | Seen A. Plus: it loads lazily behind a stand-in (today's View is not lazy). |
| 48 | Columns shown at first | Same | Seen A and C (7 of 13 at 1440; every column on a phone). |
| 49 | Fixed widths | Changed | Seen A. Since H2, Active and Lot tracked open 22 px wider than today's (98 and 122 px) for the heading arrow; every other column keeps today's width. |
| 50 | Pinned columns | Same | Seen C: Every type scrolled 600 px sideways, String stays at 37 px, Blanks held at the end; `position: sticky`. |
| 51 | Frame | Same | Seen A. |
| 52 | The table scrolls in its frame | Same | Seen after review: the page is the window's height (scroll height 900 at 900), the frame scrolled 1500 px and the heading stayed at its top (185 against the frame's 184). |
| 53 | Row | Same | Seen A. |
| 54 | Cell with its pin class | Same | Seen C; class string from today's `getCellClassName`. |
| 55 | A list's cell looks | Same, plus | Seen after review: Sample 13's empty String reads "Not set"; a Float reads 1.1, 2.2, 3.3. |
| 56 | Items' cells | Same | Seen A and C; after review Added reads "Dec 31, 2025 · Sample import" with the full time in its title, as today's Items. |
| 57 | Row editor at the end | Items goal | Nothing writes in the experiment; the display-only column is its slot (End-pinned, seen C). |
| 58 | Row selection | Removed by decision | The reading set. |
| 59 | Nothing matches | Same | Seen A. |
| 60 | No rows at all | Same | From the source: the empty row says "No items yet." and the toolbar is not drawn. Not seen: neither sample holds no rows. |
| 61 | Loading skeleton | Same | From the source: columns and widths from the view. Not seen: the rows arrive in the page before a frame is drawn. |
| 62 | Lazy menus with stand-ins | Same, plus | Seen C with the menus' module held back 6 s: Qty on hand, Unit cost, First received, Sort, Filter, View disabled at the places they take once loaded. |
| 63 | Phone cards | Same | Seen C at 390x844: heading the name, labelled lines, a blank reorder point left out, no sideways scroll. No row buttons: nothing writes. |
| 64 | Phone skeleton and toolbar | Same | Toolbar `px-3 pb-2` seen C; skeleton cards not seen. |
| 65 | Page footer | Removed by decision | The page footer is the one part that goes. |
| 66 | A refused question | Same | Seen in slice 2; now said over every row through the binding. |
| 67 | Address state | Same, plus | Seen C: a reload kept `sort=unitCost.desc`, `category=in.Supplies` and the hidden SKU. Plus: a `where` key for a tree the compact keys cannot say, and `hide`/`pin` keys. |
| 68 | Typed value waits 300 ms | Same | From the source. |
| 69 | The table assistant | Items goal | Not carried in the experiment. |
| 70 | Refused cell tint | Same, plus | Slice 2's own addition, kept. |

## The critique's missing rows

| # | Feature | State | Note |
| --- | --- | --- | --- |
| C1 | Columns fitted to the page, step-aside queue | Same | Seen A and C. |
| C2 | A column with no width takes the room left | Same | `leastFlexible` 160 px in `TableView.rules.ts`; the cap `maxWidth` is missing (no Items column has none). |
| C3 | Best matches first, "searched by the first N words", too-long search alert | Items goal | They are the Items server's search; the held source has none. |
| C4 | Held lists search only the shown, searchable columns | Missing | The search reads `searchColumnsOf` whatever is hidden; a held list's rule waits for the held lists' goal. |
| C5 | "Not set" in a facet | Same | Seen after review: listed only where a held row is blank, or while ticked. |
| C6 | Each table chooses where its state lives | Same | Items in the address, Every type in its own atoms (seen C: its filter left the address empty). |
| C7 | Right-to-left and word overrides | Same | `dir` on the frame and every popover, `labels` on header, View list and faceted filter. Not seen in a right-to-left page. |
| C8 | No toolbar when no rows are held | Same | From the source (`held === 0`). Not seen. |
| C9 | Items columns beyond nine | Same | 15 of 15. Active and Discontinued are derived properties ([a table may add a derived property](../decisions/2026-12-04-a-table-may-add-a-derived-property.md)), in today's places with today's words; with every column shown the two tabs read the same in all 155 rows (seen after the merge of `main`). |
| C10 | People, Result, Match needs | Missing | No cell holds a control yet; whether this parity bar covers People's role select and Remove is asked of Benjamin. The review's groups are rule 9's. |
| C11 | Keyboard movement through cells | Missing | Not built in steps A to C. |
| C12 | The table assistant | Items goal | As row 69. |

## Rows build 2 step A adds or changes

Build 2 step A (derived properties and formats), seen at 1440x900 and 390x844 on 2026-12-04.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| A1 | Items columns beyond nine (changes C9) | Same | 15 of 15. Active and Discontinued are derived from the stored stocking. Seen: Derived and Today's, every column shown, read the same text in all 155 rows by 15 columns, in the same order. The "Not shown" note is gone. |
| A2 | Active filterable | Same | A select filter with a facet, as today's Active. From the source (`itemsFilterKinds`, `itemsListedFacets`). Not seen. |
| A3 | Qty on hand and Reorder point with their unit | Same | Now a format that reads the row's UoM, not a hand-written cell. Checked row by row against the old cell's text on both samples. Seen: "2,455 BX". |
| A4 | A column's Format in the heading menu | Same, plus | An addition: after Asc, Desc and Hide, Default and each choice beside the column's first value drawn in it. Seen on Qty on hand, Unit cost, First received and every Every type column. Plain headings (Active, Lot tracked, Tags, Discontinued, Dimensions, Vendors) have none, as asked (PH1, since decided otherwise: N1). After the review a choice whose rule is the column's own is not listed beside Default (Qty on hand no longer lists "With its unit"), and Millions and Billions never read a non-zero value as 0 ("0.0025M"). Seen. |
| A5 | The chosen format kept | Same, plus | An addition: `format=<column>.<id>` in the address, written only when it differs from the opened view. A reload keeps it, and Default removes the key. Seen. |
| A6 | Money never rounded | Same | Currency (USD) keeps $3.3756 whole. Seen. "Currency, short" rounds by what it is. Since the third review Default is that reading and Currency (USD) is not listed beside it (T1). |

## Rows build 2 step B adds or changes

Build 2 step B (totals, coverage and the median), seen at 1440x900 light and dark and 390x844 on 2026-12-04.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| B1 | A totals row | Same, plus | An addition (today's Items has none): held at the foot of the scroll region, hairline, no colour; the row count under the first column while nothing is chosen. Seen: "155 items", "26 items" under a filter. |
| B2 | A calculation under each column | Same, plus | An addition: None, Count, Filled, Distinct, and by type Sum, Average, Min, Max, Median, read from the port's policy. Seen against the oracle: Unit cost Sum $20,580.0011, Qty on hand Sum 61,542 EA (finished goods), Median 2,778.5 EA. |
| B3 | Mixed units | Same, plus | A quantity in more than one unit reads "Mixed units" with the units on hover. Seen on all 155 rows. |
| B4 | Coverage line | Same, plus | An addition: View > Coverage, "20 of 26" under each heading. Off by default. Seen. |
| B5 | Totals kept in the address | Same, plus | `total=<column>.<calculation>` and `coverage=on`, written only when they differ; a reload keeps them. Seen. |
| B6 | Totals on a phone | Same, plus | One block after the cards that reads the count and each chosen total, each at the end of its line in figures that line up (after the review). Seen light and dark. A phone cannot choose one. |

## Rows build 2 step C adds or changes

Build 2 step C (groups and relative dates), seen at 1440x900 light and dark and 390x844 on 2026-12-04.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| C13 | The toolbar's order | Same, plus | Group sits between Filter and View; View stays last. After the review it is its icon alone (named on hover and to a screen reader) until the rows are grouped, so with nothing chosen the toolbar fits one row again: seen at 1440x900 light and dark (search and buttons at y=134, the table at y=185) and at 390x844 (View beside Group). Once grouped it widens to "Group 2" and the row wraps. PC1, since decided as built: N2. |
| C14 | Groups by exact values, nested | Same, plus | An addition: the Group menu (field list, bin, grip, no direction) and "Group by" in a heading's menu. Tags, Dimensions and Vendors are never offered. Seen: Category then UoM. |
| C15 | A group's row | Same, plus | An addition: a button with `aria-expanded`, the value drawn as its cell would, its count and the totals row's calculations under each column. Seen against the oracle: packaging 28 $205.67 Mixed units, BX 18 32,837 BX. After the review the first column's subtotal is never cut ("compon… · 29 items 29 of 29"), and a heading names its unit whatever format is chosen ("0 BX", "0 EA"). Seen. |
| C16 | Open and closed groups kept | Same, plus | `group=` and `closed=` in the address; all open at first; a reload keeps them. Seen. |
| C17 | Not set and the order of groups | Same, plus | Blanks form "Not set", last; a code by its words; rows inside a group in the query's order. Seen: 133 First received groups, Not set 22 last. |
| C18 | Groups on a phone | Same, plus | A heading above its cards, a step in per level. Seen. No subtotals on a phone heading. |
| C19 | Relative date ranges | Same, plus | Today's has no "is relative to today". The calendar gains Last 7 days, Last 30 days, This month and This year, worked out against today when the query runs and kept as the range in the address. Seen with the clock fixed: Last 30 days 2 of 155, This year 14 of 155. |

## Rows the build 2 review's fixes add or change

Fixed after the review of build 2, seen at 1440x900 light and dark and 390x844 on 2026-12-04.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| R1 | A total's calculation name | Same, plus | Read whole or not drawn, never "S…"; the trigger's name ("Calculation under Unit cost: Sum") and hover say it. Seen: "$20,580.0011" under Unit cost with no name, "Sum Mixed units" under Qty on hand. |
| R2 | A total that cannot be a number | Same, plus | "Out of range" (above or below) replaces "Too large to show"; a list column offers only Count, Filled and Distinct, and a source refuses Sum or Average of one as not allowed. Seen: the Array menu. |
| R3 | Totals of money and of floats | Same, plus | An average of unit costs read "$132.774201" (PT8, since decided otherwise: M1); a float total at 7 significant digits, a double at 15 ("763.4", "21.45", "2.714286"; PT9, since decided as built: `decisions/2026-12-04-a-float-total-shows-the-digits-its-type-keeps.md`). Seen. |
| R4 | Distinct beside groups | Same, plus | Distinct under Qty on hand counts value-and-unit pairs, as its groups do (PG1): 130 and 130 groups. Seen. |
| R5 | Facets under a relative range | Same | A range is ANDed outside the chips, so a facet still counts what ticking it shows. Seen with two chips and `within=createdAt.ThisYear`: the same counts as with no range. |
| R6 | A cell's text on hover | Same | Every plain-text cell carries its text as a title, as today's do. Seen on the first row against Today's tab. |
| R7 | The address | Same, plus | `show=` kept after a heading's action; a second format or total for one column refused by name; a column named as an address key is a table problem. Seen: the refusal line, and `show=` after Name > Desc. |

## Rows main's change to the catalog's day changes

Main's `IsoDate` now decodes to midnight UTC on the written day; the table reads it back as the day written, by
IsoDate's identity, in one place (`readingOf` in `table/Metadata.ts`). Seen at 1440x900 light on 2026-12-04, the
browser in America/Chicago.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| D1 | First received and Discontinued cells | Same | The day as written (2024-09-11, 2026-04-14), Not set when blank, in any reader's zone; Today's writes them with `DateTime.formatIsoDateUtc`, as main's Items does. Seen: the same text on both tabs. |
| D2 | The calendar and relative ranges on First received | Same | Dec 1 to Dec 3 keeps CCS-4847 2025-12-02; Last 30 days keeps CCS-4847 and KUX-3681. Seen. |
| D3 | Totals and groups of days | Same | Min 2019-01-02, Max 2025-12-06, Median 2022-07-15 under First received; 133 groups, Not set 22 last. Seen, as the oracle. |
| D4 | An override of a catalog day's column | Changed | It receives the instant the row holds, as today's Items cell does; the table's own cells, filters and totals read the Day. |

## Rows the second review's fixes change

Seen at 1440x900 light and dark and 390x844 dark on 2026-12-04.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| S1 | A total's calculation name | Same, plus | Always shown, quiet and small on its own line above the value; the totals row is two lines high once any calculation is chosen, one while none is. A group's subtotal is the value alone. Seen: "Distinct" over "2" in the 97 px Active column. Replaces R1's "whole or not drawn". |
| S2 | A Timestamp's Format choices | Same, plus | A zone variant only of a format the zone changes: ISO 8601 is listed once. Seen on Every type's Timestamp. |
| S3 | Day cells' hover | Same | First received and Discontinued set no title and line their figures up, as today's Items; Name carries one title. Seen. |
| S4 | The slider's boxes | Same | An end the column cannot hold (21.5 on Qty on hand) marks the box and keeps the range set. Seen. |
| S5 | The held Blanks column on Every type | Same | At rest it covers the end of the Decimal values: today's sticky behaviour, so nothing changed. |

## Rows the third review's fixes change

Seen at 1440x900 light on 2026-12-04.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| T1 | No Format choice reads as Default | Same, plus | A choice of the rule a column's cell already writes is not listed: Unit cost has no "Currency (USD)", Every type's numbers no "Number", its Timestamp no plain "Date and time, short". Held by a test that reads Default and every choice over Every type and over the messy sample, each with one row at the moment it runs. Seen. |
| T2 | Two choices that read the same | Same, plus | No two entries of a menu read the same for every value a column can hold. Over the Items data alone, "Relative to today, within a day" reads as Date (First received, Discontinued) and as Date and time (Added) in all 155 rows: no day there is within a day of today. It is listed wherever the type admits it (PF3, read from `explorations/data-table/decisions/2026-12-04-a-column-lists-every-admitted-format-with-declared-parameters.md` and not asked), last among the presets on a day and an instant alike. Seen. |
| T3 | Reset filters and the View search | Same | Reset leaves the focus where the browser puts it, and View's search matches the column id, as today's components do. Kept. |
| T4 | Today's tab header | Changed | Counts the rows the reference table holds, not what its own search leaves ("155 items" above 5 rows for "sanding"): `ListTable` gives no shown count. A difference of the reference tab only. Seen. |

## Rows Benjamin's four answers change

Four questions this build asked were answered by dialog on 2026-12-04; each rule now names its decision by path. Seen
at 1440x900 light on 2026-12-04.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| M1 | An average of money (changes R3) | Same, plus | Rounded half to even to the most decimals a cost may hold, read from `UnitCost`'s own schema, and drawn as money as the cells above: "$132.7742" over all 155 rows, "$26.4157" under Supplies, and each Category then UoM subtotal ("$19.1293", "$8.126", "$256.90", ...), all as the oracle. Decided: `decisions/2026-12-04-an-average-of-money-keeps-the-columns-decimals.md`. Other averages keep PT3, since decided as built: `decisions/2026-12-04-an-average-of-whole-numbers-shows-two-decimals.md`. Seen. |
| M2 | Mixed units (changes B3) | Same, plus | Sum, Average, Min, Max and the median of a quantity read "Mixed units" when its rows holding a value hold more than one unit, whatever format draws it. Decided: `decisions/2026-12-04-every-value-calculation-reads-mixed-units.md`. Only its comment changed; not looked at again. |
| M3 | Groups and Distinct of a quantity (changes R4) | Same, plus | A group is one quantity in one unit, and Distinct counts the same way: 130 and 130 groups. Decided: `decisions/2026-12-04-a-quantity-groups-by-its-value-and-unit.md`. Only its comment changed; not looked at again. |
| M4 | A column's Format choices (changes A4) | Same, plus | Every rule the column's type admits, with the parameters its table declares, and no editor. Decided: `explorations/data-table/decisions/2026-12-04-a-column-lists-every-admitted-format-with-declared-parameters.md`. Only its comment changed; not looked at again. |

## Rows Benjamin's second four answers change

Four more were answered by dialog on 2026-12-04: the plain heading against what was built, the Group button, the quick
ranges and the median as built. Seen at 1440x900 and 390x844, light and dark, on 2026-12-04.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| N1 | The plain heading's menu (changes A4, C14) | Same, plus | A heading today's Items shows as a plain label gains the others' arrow (the same trigger, icon, classes and size), opening only Format where its column has choices and Group by where it may group; never Asc, Desc or Hide. One rule, `headingEntries` (`primitives/HeadingMenu.rules.ts`). Active and Lot tracked: Group by alone (Items declared no yes-or-no words, so a Boolean had no choice; since changed, H3); Discontinued: Format and Group by; Tags, Dimensions and Vendors: neither, still plain labels. Widths and label positions matched the "Today's" tab to the pixel; the arrow cut "Active" (37 of 39 px) and "Lot tracked" (61 of 70 px), which read whole there (since widened, H2, so those two are no longer today's widths). Decided: `decisions/2026-12-04-a-plain-heading-gains-a-menu-for-format-and-group.md`. Seen. |
| N2 | The Group button (C13) | Same, plus | Its icon alone until rows are grouped, then "Group 1". Decided as built: `decisions/2026-12-04-group-is-an-icon-until-rows-are-grouped.md`. Seen ("Group 1" after grouping by Lot tracked). |
| N3 | Relative date ranges (C19) | Same, plus | Today counts; This month and This year are the whole month and year. Decided as built: `decisions/2026-12-04-a-quick-range-counts-today-and-the-whole-month.md`. Only its comment changed; not looked at again. |
| N4 | The median of an even count (B2) | Same, plus | The mean of the middle two, of days the earlier; an instant still has no median (PT7). Decided as built: `decisions/2026-12-04-the-median-of-an-even-count.md`. Only its comment changed; not looked at again. |

## Rows build 3 step A adds

Moving, pinning and sizing a column, built on `data-table/slice-5-handled` (the brief's slice 5). With nothing moved,
pinned or sized, the "Derived" tab reads as before: heading order, set and drawn widths, first row, totals row, the
View list, the document's Tab order and the first three cards at 390 matched the record taken before the step, and
each heading menu lists today's entries first. Seen at 1440x900 light and dark and at 390x844 light.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| G1 | Move left and Move right | Same, plus | After Group by in a heading's menu, each only where its column can move: never across a pinned boundary, never past a column the definition pins (Every type's String; `heldByDefinition`, still PROVISIONAL), and only on a heading that has a menu (`movesWithItsMenu`, decided: `decisions/2026-12-04-headings-with-a-menu-move-and-pin-and-every-column-resizes.md`). The Sort, Filter and Group menus and the View list list the columns in the table's order. Kept as `order=` only when it differs from the definition. Seen: Move right on SKU gave Name, Category, SKU; reload kept it; Move left wrote no key. |
| G2 | Pin to start and Unpin | Same, plus | A person pins a column to the start (never the end; a link's `pin=<column>.end` is refused with a note, G11); it sticks as a definition-pinned column does; Unpin puts it back in its defined place, so pin then unpin writes no key (decided: `decisions/2026-12-04-an-unpinned-column-returns-to-its-defined-place.md`). Not offered where pinning would leave no room to scroll every value clear (`leavesRoom`, decided: `decisions/2026-12-04-pin-to-start-is-offered-while-the-pins-and-the-widest-column-fit.md`). Kept as `pin=<column>.start`. Seen: with every column shown, Unit cost pinned stayed at the frame's start while it scrolled 600 px. |
| G3 | A column's resize handle | Same, plus | On every column of the view, drawn only on hover, focus or drag in the ring colour; a separator "Resize Unit cost" valued "104 pixels", 48 to 800 (less while a column is pinned). A drag keeps the drawn edge under the pointer in a stretched table; F2 on the heading's menu reaches it, Left and Right step 8 px, Enter or a double click return the defined width (`widthStep`, `resizeKey`, decided: `decisions/2026-12-04-f2-reaches-a-columns-resize-handle-and-a-key-press-is-8-px.md`). Not a Tab stop. Kept as `width=<column>.<px>`. Seen: drag +40 to 144, keys to 128, Enter to 104 and no key. |
| G4 | Moving a column with no menu | Same, plus | The View list's grip (drawn on hover or focus, outside the item, so the list reads as today's) drags a column, or lifts it with Space and moves it with the arrows; a move across a pinned boundary is refused. Seen: Tags lifted up six places and dragged below Added. |
| G5 | Cards | Same, plus | A card's lines follow the table's order; its heading stays the title column (`titleAt`, decided: `decisions/2026-12-04-a-cards-heading-stays-the-name-and-its-lines-follow-the-order.md`). Cards never move, pin or size. Seen at 390. |
| G6 | The first drawn column | Changed | The group's button and the totals' row count stay in the first drawn column, as before; a moved or pinned narrow column there now holds them. At 122 px (Active moved first) the group's name is cut to nothing ("· 29 items"), and the count gives way to a calculation chosen under that column. Handed up, not changed. Seen. Since decided and built: G6 below, under "Rows the answers of build 3 change". |

## Rows build 3 step B adds

Keyboard movement through the cells, built on `data-table/slice-5-handled` after step A. With nothing focused, the
"Derived" tab reads as before: headings, set and drawn widths, the first row, the totals row, every heading menu, the
totals menu, the View list, the widths with every column shown and the first three cards at 390 matched the record
taken before the step. Seen at 1440x900 light and dark.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| K1 | The table's Tab stops (changes C11) | Changed | The table is one Tab stop where it held 15: Tab from View reaches Name's heading, Tab leaves the table, Shift+Tab comes back to the cell left. A click on a cell or a heading, or a menu giving focus back, makes that cell the stop. The table keeps its table semantics, no `role="grid"` (decided: `explorations/data-table/decisions/2026-12-04-a-plain-table-with-arrow-keys-not-a-grid.md`). Seen. |
| K2 | Arrows, Home, End and the page keys (C11) | Same, plus | Up and Down over the heading, the groups' rows, the rows and the totals; Left and Right along a line; Home and End to its ends; Ctrl+Home to Name's heading, Ctrl+End to the totals' last cell; Page Up and Page Down by the rows a screen holds (17 at 900 px), never past the first or the last body row. One pure rule, `gridIntent` (`primitives/GridMove.rules.ts`), held by `GridMove.test.ts` and `GridMove.property.test.ts`. Seen. |
| K3 | A focused cell in view (C11) | Same, plus | A cell moved to is scrolled clear of the held heading, the totals and a pinned column (0 px between, seen at each), and nothing scrolls when it is already clear. The theme's focus ring (inset) shows the cell, in light and dark. Tab into the table while the rows are scrolled still scrolls them when the stop is a heading or a total, as today's frame does. Seen. |
| K4 | Menus and groups by key (C11) | Same, plus | Enter or Space on a heading or a total opens its menu; Escape gives focus back to it without scrolling (before, Escape from a totals menu scrolled the rows 666 px). On a group's row Left closes it, Right opens it, Enter and Space toggle it, and Down goes on in the column it was entered from. Seen. |
| K5 | The resize handle by key (changes G3) | Same, plus | F2 on a heading reaches its handle (the grid reads no F2); there Left and Right size, Enter resets, Escape returns, and the grid's other keys stay on it (`resizeKey`, decided as G3). Seen: 104 to 120 pixels, Up stayed, Escape back on the heading. |
| K6 | A cell that holds controls (C11) | Missing | Enter to go into a cell's controls and Escape to leave them: no body cell holds a control yet (Every type's Blanks draws text), so nothing was built. |

Rows A and B still read true after step C: on Messy (155 rows) nothing of the frame changed, and the keys of K2 to K4
were seen again on the long sample (V5).

## Rows build 3 step C adds

Drawing only the rows near the view, built on `data-table/slice-5-handled` after step B. With nothing moved, pinned,
sized or focused, the "Derived" tab reads as before: headings, set and drawn widths, the first row, the totals row,
every heading menu, the totals menu, the View list, the Tab order, every column with all shown, the first three cards
at 390, the table's attributes, the region's classes, the 155 body rows and the body's markup length matched the
record taken before the step. The one difference is the file switch's third choice. Seen at 1440x900 light, and at
390x844 on the long sample.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| V1 | A long sample | Same, plus | The file switch's third choice, "items_messy.csv × 97": the messy sample repeated 97 times, 15,035 items, every id, SKU and name across copies distinct, the names that repeat inside the sample repeating inside each copy (`source/LongSample.rules.ts`, built on its first read). Held by `source/LongSample.test.ts`. Seen: "15,035 items". |
| V2 | Only the rows near the view are drawn (changes 52) | Same, plus | Past 500 rows (`virtualFrom`, decided: `decisions/2026-12-04-a-list-over-500-rows-draws-only-the-rows-near-the-view.md`) the body draws the rows the view meets and ten more each side (`overscanLines`, PROVISIONAL, a tuning value not asked), with spacer rows holding the room above and below; 500 or fewer draw every row as before. One pure rule, `rowWindow` (`table/RowWindow.rules.ts`), held by `RowWindow.test.ts` and `RowWindow.property.test.ts`; row heights measured per kind. Our own rule, not `@tanstack/react-virtual` (decided: `explorations/data-table/decisions/2026-12-04-a-long-list-is-windowed-by-a-rule-of-our-own.md`). Seen: 34 rows drawn at the top of 15,035; jumps, slow and fast wheels and the end never showed a spacer under the heading, in the middle or over the totals. |
| V3 | Heading and totals held over a long body | Same | The heading stays at the frame's top and the totals at its foot while the body scrolls 556,367 px; a scroll draws neither of them again. Seen. |
| V4 | Totals, counts and groups over every row | Same | Worked out over all rows, never the drawn ones: Unit cost's Sum on Long $1,996,260.1067 (97 × Messy's), Category = supplies "3,589 of 15,035 items", the five groups' counts adding to 15,035. Moving, pinning, sizing or opening a group no longer works them out again (critique F19). Seen. |
| V5 | The keys over a long body (changes K2, K3) | Same, plus | Up, Down, Page Up, Page Down, Ctrl+Home and Ctrl+End move over every line, drawn or not: the grid reads the lines from the screen, and a line it lands on is drawn and focused after the next draw, scrolled clear of the heading and the totals. The focused row stays drawn while the frame scrolls away from it. Seen: Page Down to row 19 and 36, Ctrl+End then Up to row 15036 with 0 px over the totals, a wheel to the end with no blur, Down back to row 5 at 111 px; grouped, Left and Right on a group and Ctrl+End then Up to row 15041. |
| V6 | Row count and row index for assistive tech | Same, plus | Only while windowed: the table's `aria-rowcount` (the lines plus the heading and totals, 15037) and each drawn row's `aria-rowindex`; spacer rows `aria-hidden`. A list of 500 or fewer carries none of them. Seen; held by `primitives/DataTable.component.test.tsx`. Not heard in a screen reader. |
| V7 | Cards on a long list | Changed | Not windowed: 390x844 on Long drew 15,035 cards, the first after 6.2 s. Seen. Decided as built, the cost kept in the experiment's note: `decisions/2026-12-04-a-phones-cards-are-not-windowed-and-the-cost-is-recorded.md`. |

## Rows the review of build 3 changes

Fixes of the review of build 3, on `data-table/slice-5-handled`. With nothing moved, pinned, sized or focused the
"Derived" tab reads as before: set widths, first row, no note. Seen at 1440x900 light, the pinned edge also dark, the
View list also at 390x844.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| G4 | Moving a column from the View list (changes G4) | Same, plus | The grips are no Tab stop: the open list keeps today's one stop (its search box) and arrow path. Ctrl+Up and Ctrl+Down move the highlighted column a place within its run (held at the start, held nowhere; a column the definition holds never moves). Each run is its own sortable, so a drag or a lifted grip never shows a move across pinned columns. The live region names the column by its label and its place among the listed columns ("Unit cost moved to position 3 of 14 columns."), and a refused step says why. Seen. |
| G7 | Held columns in a narrower frame (changes G2) | Same, plus | Where a frame cannot hold every pin and still show the widest other column (an address opened on a smaller screen), the last pins a person made scroll with the rest and the screen names them; the view and the address keep them (`heldInRoom`, decided: `decisions/2026-12-04-pins-a-narrower-screen-cannot-hold-scroll-with-the-rest.md`). Seen at 1024x768 with `?pin=uom.start,name.start&width=uom.800`. |
| G8 | A held column's edge (changes G2) | Same, plus | While the table is scrolled sideways, the columns held at the start draw a hairline in the border colour on their trailing edge, heading and totals included; at rest nothing changes. Seen light and dark. |
| G9 | Old addresses and repeated keys (changes G1) | Same | `pin=` reads as a set in the definition's order, as before this build (held against values from the reader at `9f4b6a91e`); pins made in another order also write `order=`. A key said twice reads its first value and the address note names the second. Seen. |
| G10 | The drag's test (changes G3) | Same | The property lays the table out with a model of its own (each column spread in proportion to its set width, display columns included, any spread): the width is the whole one nearest the pointer, within 1 px where the table is spread at most twice. The browser measure stays the proof the model matches Chrome. |
| V8 | A key on a line not yet drawn (changes V5) | Same | The cell stays pending in the grid's state until the draw that adds it (at most 3 s), so a late draw on a busy page cannot leave focus on the old cell while the stop names the new one. Seen with the page made busy on each key: focus and the stop agreed after every key. |

## Rows the answers of build 3 change

Fifteen answers of 2026-12-04, three of them built here on `data-table/slice-5-handled`, with one fix of the held
columns' edge. With nothing moved, pinned, sized or focused, the "Derived" tab reads as before: the heading, body and
totals rows' markup (also grouped by Category) and the View list's markup, its generated ids aside, were the same
before and after; the first three cards at 390x844 read as before. Seen at 1440x900 light and at 390x844 light.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| G6 | A group's button and the row count (changes G6) | Same, plus | Both sit under the title column (Name) wherever it is drawn, moved or pinned; the cells before it hold their subtotals, as the cells after it do. A calculation chosen under a column drawn first shows in that column's totals cell; one chosen under Name takes the count's place there, as it did when Name was first. One rule, `titleAt` (`table/TitleColumn.rules.ts`), also names the card's heading. Decided: `decisions/2026-12-04-a-groups-name-and-the-row-count-sit-under-the-name-column.md`. Seen: Active moved first, grouped by Category, the button under Name read "Category: components · 29 items" whole; Filled under Active read "Filled 155 of 155" beside "155 items" under Name; Down from Active's heading reached the button, Left closed it, Right opened it, Enter toggled it, Down reached row 1's Active "Yes". |
| G10 | Reset columns | Same, plus | View ends with "Reset columns", apart and centred as the faceted list's Clear filters, only while the order, a width or a pin differs from the definition's (`laidOutApart`). It puts the three back and leaves shown and hidden columns, formats, calculations, grouping, sort, filter and search (`resetColumns`, held by a property over any gestures). Decided: `decisions/2026-12-04-view-offers-reset-columns-after-a-change.md`. Seen: after Move right, Pin to start and a width, the address lost `order=`, `pin=` and `width=` and kept `search=`, `hide=` and `group=`. |
| G11 | A link's pin to the end (changes G2) | Same | `pin=<column>.end` from a link is refused and the address note names it, as a width out of range is; the address's other keys still read. A column the table's definition holds at the end (none does today) stays there. Decided: `decisions/2026-12-04-a-link-cannot-pin-a-column-to-the-end.md`. Seen: `?pin=sku.end,unitCost.start&width=name.300` held Unit cost, sized Name and said "pin: "sku.end" pins to the end, which a link cannot." |
| G8 | Two held columns' edge (changes G8) | Same, plus | A second column held at the start draws its own divider, so nothing scrolled underneath shows through between two held columns. Seen by its builder at 1440x900 with `?pin=sku.start,unitCost.start`, every column shown, scrolled 600 px; not looked at again here. |

## Rows slice 4 adds or changes

Three more answers of 2026-12-04, built on `data-table/slice-4-headings-and-answers`. Read from the source and its
tests; none of the three is recorded as seen on screen.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| H1 | A column whose format reads a unit (changes M4) | Same, plus | A column whose own format reads a unit lists only the formats that keep it: Default, Number, Thousands, Millions, Billions. Qty on hand and Reorder point no longer list Percent, Per mille and Basis points (which read "245,500%" for 2,455 BX, the unit dropped); a plain number column still lists every rule its type admits. Decided: `explorations/data-table/decisions/2026-12-04-a-column-that-reads-a-unit-lists-only-formats-that-keep-it.md`. Held by `table/FormatChoice.matrix.test.ts` and `table/TableAddress.test.ts`. |
| H2 | Active and Lot tracked widths (changes 49, N1) | Changed | Today's 76 and 100 px plus the heading arrow's 22 px (16 px and a 6 px gap): 98 and 122 px, so "Active" and "Lot tracked" read whole beside the arrow; every other column keeps today's width. Decided: `decisions/2026-12-04-a-column-widens-for-its-headings-arrow.md`. Held by `DataTable.test.ts`. |
| H3 | Active's and Lot tracked's words (changes N1) | Same, plus | Default stays today's Yes and No. Format adds one declared pair each: Active "Active or Inactive", Lot tracked "Lot tracked or Not tracked", said alike by the cells, cards, group headings, facet list and filter menu, and kept in the address. Both headings' menus now list Format and Group by. Decided: `decisions/2026-12-04-a-yes-no-column-offers-the-words-its-table-declares.md`. Held by `DataTable.test.ts` and `table/TableAddress.test.ts`. |

## Rows the answers of slice 6 change

Three answers of 2026-12-04 built on `data-table/slice-6-answers`. With nothing switched on, moved or filtered the
"Derived" tab reads as before: the headings at their set widths, row 1, the totals, one `tabindex="0"`; View gains only
"Type icons" after Coverage. Seen at 1440x900 light and at 390x844 light.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| T1 | Type icons in the headings | Same, plus | Off at rest. View's "Type icons", composed as Coverage, puts the column's type icon before each heading's label (one rule, `typeIcon`, over the thirteen data types), kept as `icons=on`; a malformed value is refused with a note. Cards do not change. Decided: `decisions/2026-12-04-type-icons-are-off-until-switched-on-from-view.md`. While on, every column is drawn 22 px wider (the icon's 16 px and its 6 px gap, `iconRoom`), so each label reads whole beside its icon at its set width, as the decision's rationale has it; the view and the address keep each column's own width, and at rest nothing is added. Seen on Derived and Every type: at 1100x900 with Active and First received shown (the table wider than its frame) every label whole, where before UoM, Unit cost and First received were cut; at 1440 at rest the set widths as before. |
| 15 | Date filter on the calendar (changes 15) | Same, plus | Its label reads in words in the reader's language with the month in full, as today's: "January 1, 2024 - June 30, 2024" in English, "1 de enero de 2024" in Spanish. The cells keep year-month-day. Decided: `decisions/2026-12-04-a-picked-day-reads-in-words-on-its-filter.md` and `decisions/2026-12-04-a-picked-days-month-is-written-in-full.md`. |
| 28 | A day or a day range (changes 28) | Same | A day is read in the reader's zone, now decided: `decisions/2026-12-04-a-picked-day-is-read-in-the-readers-zone.md`. Its label as in 15. Not looked at again for the zone. |
| C17 | Not set and the order of groups (changes C17) | Same, plus | Grouped by a yes or no, the Yes group comes first; sorted ascending, No first, and rows inside a group follow the sort. Decided: `decisions/2026-12-04-a-yes-group-comes-first-and-a-sort-puts-no-first.md`. Seen: "Active: Yes · 141 items" above "Active: No · 14 items", with or without `sort=isActive.asc`; grouped by Category and sorted by Active, No rows first in every group. |

## Checks after switching the screens to table definitions

At 1440 × 900, Derived opened with Name, SKU, Category, UoM, Unit cost, Qty on hand, Active and Vendors.
Brass Washer M6 was first at $26.99 and 2,455 BX. The footer read 155 items, and the grid had one tab stop.
The category groups counted 29, 26, 28, 35 and 37. Grouping by Active showed Yes (141) before No (14).
Searching for Washer returned 7 items. Typing 20 and 30 in the Unit cost range returned 18.

Showing Added displayed “Dec 31, 2025 · Sample import.” Type icons added 22 px to each of the eight columns.
After moving SKU, pinning Unit cost and resizing it from 104 to 120 px by keyboard, Reset columns restored
the opening layout and cleared the layout changes from the address. The long sample showed 15,035 items with
35 row elements mounted at the top and 46 in the middle. At 390 × 844, Brass Washer M6 headed the first card
and the document was 390 px wide. Every type opened with 40 rows and its String column pinned. Filtering
for Yes showed 11 rows and kept the address empty.

## Rows editing in a cell adds or changes

Steps 1 to 11 of [report 11](11-editing-in-a-cell.md#8-the-steps), built on `data-table/slice-8-editing`. With nothing
edited the Derived tab reads as before (headings at their set widths, row 1, the totals, one `tabindex="0"`); the
harness row gains Role and Someone else. Seen at 1440x900 light and dark and at 390x844 light and dark; the
experiment's NOTE.md, "Editing a value in its cell", records what was typed and read.

| # | Feature | State | Note |
| --- | --- | --- | --- |
| E1 | Editing a value in its cell (changes 57) | Same, plus | Items today edits a row in its form editor; the Derived tab's Items table also edits a cell where it stands, for an editor only. Enter, F2 or a double-click opens the DataGrid's editor, carried over: a box for a text, a number or a day (with "$" or the row's unit beside it, a day's calendar), a list for a code or a yes or no. Enter saves and keeps focus on the cell; Escape never saves. Seen. The row editor at the end stays an Items goal. |
| E2 | Refused values | Same, plus | A value its column cannot hold is said by the box and on the line under the toolbar, in Items' words where Items has them and the five decided sentences where it has none. Seen: 21.5 in Qty on hand. |
| E3 | The line under the toolbar | Same, plus | Names the record, the column, the old value and the new, with Undo; Ctrl+Z undoes this visit's saves newest first, and says why when it cannot. Seen: two undos on one row; a refused undo on a row edited by hand. |
| E4 | Someone else's save, a gone item | Same, plus | A conflict offers "Take" the stored value or "Save" the person's, neither preselected; a save to an item no longer stored says it may have been taken back with its import. Seen on rows edited by hand (Save as someone else, Remove). |
| E5 | The UoM notice | Same, plus | The UoM list says what the quantities will read in the highlighted unit before it saves. Seen. |
| E6 | Held in place | Same, plus | An edited row keeps its place while focus is in it, with a quiet line saying it will leave the filter, move into another group or move in the order; counts and totals read what is stored at once. Seen under a filter, a sort and a grouping. The words for a sort, "Its place in the order changes when you move on.", are decided ([decision](../../../decisions/2026-12-05-a-held-row-moved-by-the-sort-says-its-place-changes.md)), and a held row whose item is gone reads the save's gone words ([decision](../../../decisions/2026-12-05-a-held-row-whose-item-is-gone-reads-the-saves-gone-words.md)). |
| E7 | A viewer | Same | No editor opens and nothing on screen changes for a viewer. Seen (harness Viewer). |
| E8 | A phone's card | Same | Nothing edits in place on a card (decided). Seen at 390x844. |
| E9 | Every type | Missing | Its table does not edit: its binding gives no write side. |
