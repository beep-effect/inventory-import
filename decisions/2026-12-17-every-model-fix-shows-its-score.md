---
type: Decision
title: "Every model fix shows its score, wherever it is offered"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
options:
  - "Every model fix"
  - "Review only"
recommended: "Every model fix"
answer: "Every model fix"
---

**Decision**

I chose one rule everywhere: wherever the app offers a model's suggestion, its score is shown beside the guard's
word, as [a percent likely right](2026-12-17-a-score-reads-as-percent-likely-right.md). The agent recommended the
same.

**Answer**

Today every model suggestion is offered in Review: a name or category as a proposal on its row, and a column for an
unmatched field as an offer above the table. All of them show the score. The question named the Match step as a
second place; the Match step offers no suggestions on `main`, so nothing is added there.

**Why**

A score shown on one screen and hidden on the other would make the same kind of fix look surer in one place.
