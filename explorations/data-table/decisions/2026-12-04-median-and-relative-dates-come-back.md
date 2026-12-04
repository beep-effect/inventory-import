---
type: Decision
title: "The median and relative date filters come back into the experiment; histograms stay deferred"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Median and relative dates"
  - "Those, plus histograms"
  - "Nothing more for now"
recommended: "Median and relative dates"
answer: "Median and relative dates"
---

Question: Benjamin wrote that the table "should support aggregation & more" ([CAPTURE.md](../CAPTURE.md)). Beyond
the totals row and groups with subtotals
([exact groups, nested, with subtotals](2026-12-04-exact-groups-nested-with-subtotals.md)), which of the things
[the prune](2026-12-04-the-tables-core-only.md) cut from his port come back in this experiment?

Answer: the median and relative dates. A percentile metric, offered as the median and exact over the held rows, is
a calculation of the totals row and of each subtotal. A date or timestamp column can be filtered by a range
relative to today ("in the last 30 days"). Small histograms under the slider and the calendar, which need bucketed
groupings, stay deferred. "I chose; the agent recommended the same."

Rationale: both compute exactly over held rows and need no rule for bucket edges or zone boundaries, the reason
bucketed groupings were left out. Rejected: those plus histograms (reverses the deferral of bucketed groupings and
needs their edge rules decided); nothing more for now.

Reverse: the median leaves the list of calculations and the relative ranges leave the date filter; each is one
entry.
