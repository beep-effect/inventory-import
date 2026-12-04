---
type: Research
title: "The live Signalt table, as seen"
description: "What the Signalt demo table showed in a browser on 2026-12-04: its bars, a column's menu, its filter, the totals row, and what it does not have."
---

# The live Signalt table, as seen

Opened in Chrome on 2026-12-04 at `https://signalt-table.vercel.app/dashboard/tabeller/regnskap-oslo` ("Accounting
firms in Oslo", demo data, dark theme, a 1568 by 759 window). Two screenshots are kept outside git in
`.scratch/shots/` (`signalt-table-overview.jpg`, `signalt-table-column-filter.jpg`); this page is the record of what
they showed. Four things were clicked: the toolbar's filter icon, the Stage column's heading, "Filter" in its menu
and the Revenue column's totals cell. Nothing else was tried: sorting, drag select, the context menu, editing a
cell, the record sheet, the keyboard and the light theme are **not seen on screen** here; report 03 reads them from
the source.

## What is on the screen

| Part | What it showed |
| --- | --- |
| Toolbar, left | An "Auto-run" switch, a view menu reading "Default view", "10/10 columns", "34/34 rows", a filter icon, a sort icon, and one "Search table" box |
| Toolbar, right | "Export", "Ask", and "Enrichments" as the one outlined button |
| Column headings | An icon for the column's type before its label (a building for Company, a link for Domain, a hash for Org no., a tag for Stage, a person for CEO, an envelope for Email, a phone, a banknote for Revenue). Enrichment columns carry a small play button at the right of the heading. A last "Add column" heading |
| Coverage row | Under each heading, a thin bar and a percentage of rows that have a value: "100%" with a tick for Company, Org no. and Stage, "97%" for Domain, "18%" for CEO, "15%" for Email |
| Rows | About 26 px tall, a checkbox first. Company is a logo and a name; Domain is a pill ("equinor.com"); Org no. is monospaced digits grouped in threes ("976 240 391"); Stage is a pill with a coloured dot and a word ("Won", "Lost", "In talks", "Qualified", "Proposal sent", "New"); Revenue reads "NOK 73.9M"; an enrichment that found nothing reads "No match" in a dimmer colour; a cell not yet run is empty |
| Grid | Hairlines between columns and between rows, no zebra, no heavy header fill |
| Totals row | Pinned under the rows: "Count 34" under the first column, and under every other column a dim "Calculate" that appears on hover |
| Under the table | Sheet tabs ("Overview", "Accounting firms in Oslo", "Add"), a progress bar "16% of table done", "Stop" and "History" |

## What the clicks showed

- **The filter icon** opened a small popup titled "Filter" with one ready-made entry, "Only rows with email". It is
  a list of saved filters, not a filter builder.
- **A column heading** (Stage) opened a menu: "Sort ascending", "Sort descending", "Filter", then "Move left", "Move
  right", "Hide".
- **"Filter" in that menu** opened a popup anchored under the heading: the column's name, an operator select reading
  "is", a "Pick a value" box and a filled "Apply filter" button. One column, one operator, one value. No list of the
  column's values with counts was shown before picking.
- **A totals cell** (Revenue) opened a menu titled "Calculate · Revenue": None (ticked), Count, Count empty, Count
  filled, Percent filled, Sum, Average, Min, Max.

## What it does not have

Not on any surface that was opened: grouping rows by a column, facet counts (how many rows each value would leave),
a filter of several conditions joined by and/or, a pivot, or a subtotal under a group. Benjamin's capture asks for
grouping and faceted filters, so on those two the Signalt table is a reference for the look and the feel, not for
the feature.
