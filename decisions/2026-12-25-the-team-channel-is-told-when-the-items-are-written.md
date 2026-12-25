---
type: Decision
title: "The team channel is told when the items are written"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
governs:
  - packages/catalog/domain/src/Import/TellTheChannelWhenWritten.policy.ts#TellTheChannelWhenWritten
  - packages/catalog/domain/src/Import/TellTheChannel.policy.ts#TellTheChannel
  - packages/catalog/domain/src/Import/ImportNoticeRecipient.view.ts#NoticedConfirmation
options:
  - "When items are written"
  - "At the press"
recommended: "When items are written"
answer: "When items are written"
---

**Question.** The team channel is told `<name> imported N items` at the moment of the press, with the planned
counts. The mail waits until the items are written and gives the final counts, so the two can differ. When should
the channel be told?

**Answer.** I chose when the items are written. The agent recommended the same. The channel then gets the same final
counts as the mail and the Result step. The notice of a take-back stays as it is.

**Why.** A row can change between the press and the write. A new item may already be there by then, and a
replacement may be left out because the stored item changed. Told at the press, the channel can name a number that
the mail and the Result step then contradict.
