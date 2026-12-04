---
type: Decision
title: "A total of Float or Double values shows the digits the type keeps"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "The digits the type keeps"
  - "Every digit"
  - "As many decimals as the cells show"
recommended: "The digits the type keeps"
answer: "The digits the type keeps"
---

# A total of Float or Double values shows the digits the type keeps

**Question.** A sum of floating-point values carries binary noise: cells reading 1.1, 2.2 and so on sum to
763.3999938964844. No Items column is a Float or a Double today; the experiment's "Every type" table has both. How
many digits does such a total show in the new data table?

**Answer.** I chose the digits the type keeps. The agent recommended the same. A Float total shows 7 significant
digits (763.4) and a Double total 15.

**Rationale.** Those are the digits each type really holds; beyond them the digits are noise that reads as a
wrong number beside cells that add up. Every digit shows the noise. Rounding to the decimals the cells show ties a
total's precision to how the cells happen to be formatted.

**Reversal.** A new decision that names another number of digits; it is one rule of the totals.
