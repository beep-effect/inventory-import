---
type: Decision
title: "A list of more than 500 rows draws only the rows near the view"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "More than 500"
  - "More than 1,000"
  - "Always window"
recommended: "More than 500"
answer: "More than 500"
---

# A list of more than 500 rows draws only the rows near the view

**Question.** The new table draws only the rows near the view when a list is long. Above how many rows? Below the
threshold every row is in the page, so the browser's find-in-page and a screen reader's table commands see the
whole list.

**Answer.** I chose more than 500. The agent recommended the same.

**Rationale.** The messy sample (155 rows) is drawn exactly as before, and 15,035 rows needed the window to scroll
without a dropped frame. 500 itself was not timed at the edge, but it is far below where trouble showed. 1,000 was
not timed and its first draw may be felt. Always windowing changes the page's markup for short lists and hides
rows out of view from find-in-page.

**Reversal.** A new decision with another number, with a timing at that number; it is one constant
(`virtualFrom`).
