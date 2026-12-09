---
type: Decision
title: "Two scratchpad fallbacks stay as written"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep both as they are"
  - "Fix both in #1367"
  - "Fix later, separately"
recommended: "Keep both as they are"
answer: "Keep both as they are"
---

I was asked about two fallbacks left in the data-table experiment after #1367 met the `defaults` law. The first is
`defaultLabel` in `table/Label.rules.ts`, which takes the value of a decode that cannot fail; each alternative
throws or is refused by tsgo. The second is a few ternaries in the slider and range filters, which fall back on
nullable values, not Options.

I chose to keep both as they are; the agent recommended the same. The `defaults` law in CI is the judge: if it
flags either, it is fixed then. Nothing changes for the person using the table.
