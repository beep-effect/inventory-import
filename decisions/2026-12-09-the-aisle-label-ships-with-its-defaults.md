---
type: Decision
title: "The aisle label ships with its defaults"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Merge it, keep defaults"
  - "Close it as a trial"
  - "Merge, change defaults"
recommended: "Merge it, keep defaults"
answer: "Merge it, keep defaults"
---

# The aisle label ships with its defaults

I chose; the agent recommended the same.

**Question.** Pull request #1374 was opened as a trial that added an aisle label to items, with "do not merge" in its
body. Should it be merged, closed, or merged with other defaults?

**Answer.** I chose to merge it and keep the three defaults it was built with:

- **An optional label of 1 to 64 characters, trimmed.** An item with no label holds none, never an empty text, and a
  label never starts or ends with white space.
- **Set only by an edit, never by an import.** An import neither reads, compares nor clears it, so a second import of
  a file leaves a label someone typed as it was.
- **No search, sort or filter on the Items column.** The label is shown on Items and changed in the item's editor;
  nothing more.

**Reversal.** Letting an import set the label, or searching, sorting or filtering by it, would each be a new decision.
