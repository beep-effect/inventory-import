---
type: Decision
title: "An unsettled row's outcome is stored in its reason"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "In the stored reason"
  - "New column on importOutcome"
  - "Don't store it; split only Left out"
recommended: "In the stored reason"
answer: "In the stored reason"
---

# An unsettled row's outcome is stored in its reason

**Question.** A confirmed import stores a row nobody settled as `DecidedBy` `Nobody`, with its reasons, so the Result
step cannot tell "Needs a decision" from "Cannot import" (on the sample after one edit, 43 rows the confirm sheet
counted as 22 and 21). From now on Confirm stores each unsettled row's outcome. Where does it live?

**Answer.** Benjamin chose the recommendation: in the reason JSON each not-imported row already stores. No D1
migration. New imports show the parts as the confirm sheet did. Imports confirmed earlier have no stored outcome and
are shown under one label with a note saying why they cannot be split.

**Rationale.** The confirm plan already knows each row's outcome, and the reason is where a not-imported row's
account of itself is kept. A column would need a migration and a rule for earlier rows that stay empty anyway.
