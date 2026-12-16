---
type: Decision
title: "The match step's column picker keeps its None item"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/ui-sdk-migration
options:
  - "Keep the \"None\" item"
  - "Use the clear (X) button"
recommended: "Keep the \"None\" item"
answer: "Keep the \"None\" item"
---

# The match step's column picker keeps its None item

**Question.** The match step's picker of a file column was a native select with a "None" choice. On ui-sdk it is a
`Select`. "None" can stay an item of its list (the value `none`, read back as no column), or go, with the picker's
clear (X) button unpicking a column instead.

**Answer.** I chose to keep the "None" item. The agent recommended the same.

**Rationale.** The screen looks and works as it did: a person unpicks a column the way they always have. The clear
button would save one list item but teach a new way to do it.

**Reversal.** A new decision for the clear button; the picker in `packages/catalog/web/src/Match/MatchStep.screen.tsx`
changes, nothing stored does.
