---
type: Decision
title: "A late take-back is said in the words of a late import"
date: 2026-12-26
state: answered
chose: orchestrator
asked: delegated
options:
  - "Say it took longer than usual"
  - "Keep saying it was interrupted"
recommended: "Say it took longer than usual"
answer: "Say it took longer than usual"
decides: goals/alchemy-domain-uptake#3
governs:
  - packages/catalog/web/src/Result/ResultStep.rules.ts#finishedLateSentence
  - packages/kernel/src/Activity.catalog.ts
supersedes:
  - "decisions/2026-12-10-a-cut-off-take-back-is-finished-and-said#the server finishes D1's take-back itself, and the words say it was interrupted"
---

# A late take-back is said in the words of a late import

**Question.** Benjamin decided that a take-back is late when it
[finished more than a minute after the press](2026-12-25-finished-late-means-over-a-minute-after-the-press.md). The
words on screen still come from the older rule, where late meant that its request was cut off. A take-back that is only
slow was never interrupted. What do the Result step and Activity say?

**Answer.** Say it took longer than usual. The orchestrator chose this, to whom Benjamin delegated the small decisions
of this step. The words are those a late import already has:

| Where | Before | Now |
| --- | --- | --- |
| Result step | "The take-back of items_messy.csv was interrupted and has now finished: removed 155 items." | "The take-back of items_messy.csv took longer than usual and has now finished: removed 155 items." |
| Activity | "Finished a take-back that was interrupted" | "Finished a take-back late" |

**Rationale.** The app says only what it knows. It knows how long the take-back took, and not whether a request was cut
off. Activity gives an old line its title from the same words, so past late take-backs read the new title too.

**What it replaces.** Of the decision on
[a take-back that was cut off](2026-12-10-a-cut-off-take-back-is-finished-and-said.md), the words, and the server's
finishing of D1's own take-back. There is no second write left to finish: the catalog's model goes on by itself until
the last item is done. That a late take-back is said at all stands.

**How to reverse.** A new decision. The words are not stored with the import, so changing them changes no record.
