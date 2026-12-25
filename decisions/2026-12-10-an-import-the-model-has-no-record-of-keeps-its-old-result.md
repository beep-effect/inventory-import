---
type: Decision
title: "An import the model has no record of keeps its old Result"
date: 2026-12-10
state: superseded
chose: benjamin
asked: dialog
options:
  - "Keep the old read for those"
  - "A sentence, no counts"
  - "Copy them into the model"
recommended: "Keep the old read for those"
answer: "Keep the old read for those"
decides: goals/alchemy-domain-uptake#3
superseded_by:
  - "decisions/2026-12-25-imports-the-model-has-no-record-of-are-retired"
---

# An import the model has no record of keeps its old Result

**Question.** Some confirmed imports have no record in the catalog's model: every import confirmed before Confirm went
through the model, and any that still takes the fallback of
[2026-11-30](2026-11-30-an-import-the-model-has-no-record-of-finishes-as-before.md). For such an import the model
answers `ImportNotFound`. Once the Result step reads the model (`ImportResultCounts` and `ImportOutcomes`), what does it
show for one of them?

**Answer.** I chose; the agent recommended the same. The Result step shows the model's answer when the model has the
import, and today's `importBatch`/`importOutcome` read when it has not. Nothing on screen changes for an older import.
The old read leaves once no such import remains, as the fallback's decision already says of the fallback.

**Rejected.** A sentence with no counts would take the Result from every older import. Copying them into the model
goes against decision 37 ("start empty").
