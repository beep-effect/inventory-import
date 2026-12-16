---
type: Decision
title: "Ctrl+Home and Ctrl+End move focus and leave the rows where they are"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Focus only"
  - "Scroll the rows too"
recommended: "Focus only"
answer: "Focus only"
---

# Ctrl+Home and Ctrl+End move focus and leave the rows where they are

**Question.** In a long, scrolled table, Ctrl+Home moves focus to the first heading and Ctrl+End to the last total.
Both rows are always in view, held at the top and the foot. Do the rows also scroll to the top or the bottom?

**Answer.** I chose focus only. The agent recommended the same. The rows stay where the person was reading; Down
from the heading reaches the first row and scrolls to it, and Up from the totals reaches the last row.

**Rationale.** Focus reaches both rows without moving what the person is reading. Scrolling as a spreadsheet does
would jump the list on a key that only names the heading or the totals.

**Reversal.** A new decision that scrolls; it is one rule (`gridIntent`).
