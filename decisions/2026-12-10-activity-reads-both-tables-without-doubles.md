---
type: Decision
title: "Activity reads both tables, each import line once"
date: 2026-12-10
state: answered
governs:
  - packages/catalog/host/src/ModelLineStore.adapter.ts
chose: benjamin
asked: dialog
options:
  - "Read both, no doubles"
  - "Model lines only"
  - "Copy old lines across"
recommended: "Read both, no doubles"
answer: "Read both, no doubles"
decides: goals/alchemy-domain-uptake#3
---

# Activity reads both tables, each import line once

**Question.** Activity's import lines move onto the model's `importLineRow` with the Result move, and Confirm and Take
back stop writing their line to the old `activity` table in the same change (the
[Activity decision](../explorations/alchemy-domain/decisions/2026-12-03-activity-reads-the-model-s-import-lines-with-the-result-move.md)).
What happens to the lines written before the change, and to lines for an import the model has no record of?

**Answer.** I chose; the agent recommended the same. Activity reads `importLineRow` for an import the model has, and
the old `activity` line for an import it has not. Each confirm and take-back appears once, and no earlier line
disappears.

**Rejected.** Reading the model's lines alone drops every line from before the change and every line of an older
import. Copying the old lines across needs the doubles removed for every confirm made since the hosting, when both
tables were written.
