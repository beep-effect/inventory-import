---
type: Decision
title: "Finished late means more than a minute after the press"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "Over a minute after press"
  - "Only the Activity line"
  - "Drop it"
recommended: "Over a minute after press"
answer: "Over a minute after press"
decides: goals/alchemy-domain-uptake#3
governs:
  - packages/catalog/domain/src/Draft/ImportBatches.rules.ts
confirms:
  - "decisions/2026-12-25-a-confirm-finished-late-is-said"
supersedes:
  - "decisions/2026-12-10-a-cut-off-take-back-is-finished-and-said#a take-back is said to be finished late only where its request was cut off, however soon it was finished"
---

# Finished late means more than a minute after the press

**Not built yet.** Step 8 of
[the settled steps](../goals/alchemy-domain-uptake/history/2026-12-25-how-the-old-import-tables-leave.md) builds it, with
the two times that step 5 makes readable. Until then a confirm and a take-back each follow their earlier rule.

**Question.** Today "finished late" is said when the server had to finish a press whose own request had not. Once only
the catalog's model writes an import, there is no second write left to finish. What does "finished late" mean then?

**Answer.** Over a minute after the press. I chose; the agent recommended the same. The Result step and Activity say it
whenever the items arrived, or were taken back, more than a minute after the press, whatever the cause.

**Rationale.** After a minute the person has probably left the page, so they should be told when their items changed.
The other options were saying it in Activity only, and no longer saying it.

A very large file could take more than a minute with nothing wrong, and would show the message too.

**What it confirms and replaces.** It confirms the orchestrator's decision on
[a confirm finished late](2026-12-25-a-confirm-finished-late-is-said.md) and widens it to every cause and to take-backs.
Of the decision on [a cut-off take-back](2026-12-10-a-cut-off-take-back-is-finished-and-said.md) it replaces only when
the message is shown. A cut-off take-back is still finished for the person.

**Left to step 8.** The take-back's message today says it "was interrupted", which is not true of one that was only slow.
The question did not settle the new words.

**How to reverse.** A new decision. Lines already in Activity stay as they were recorded.
