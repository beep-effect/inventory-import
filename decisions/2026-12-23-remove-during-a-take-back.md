---
type: Decision
title: "Remove is refused while an import is being taken back"
date: 2026-12-23
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse until it finishes"
  - "Remove waits, then removes"
  - "Remove now, finish after"
recommended: "Refuse until it finishes"
answer: "Refuse until it finishes"
governs:
  - packages/catalog/domain/src/Import/commands/RemoveImport.command.ts
  - apps/inventory/test/server/TakeBack.slow.test.ts
---

# Remove is refused while an import is being taken back

**Question.** What should happen when someone presses Remove on a reopened import while its take-back is still
working through the items? Today the import can disappear with some of its items still in the Items list.
The 155-item sample takes about 5 to 7 seconds to take back.

**Answer.** Refuse until it finishes. I chose; the agent recommended the same. The person reads
“This import is still being taken back. Remove it once that finishes.” The refused press changes nothing.
Once the take-back finishes, Remove works if nothing was kept.

**Why.** This extends [the rule for Confirm and Reopen](2026-11-30-an-import-being-taken-back-cannot-be-reopened-or-confirmed.md)
and follows [the wording for Reopen](2026-11-30-reopen-during-a-take-back-says-it-is-still-being-taken-back.md).
Waiting to remove would leave the person waiting on a press for several seconds or longer. Removing first
would leave the take-back to finish without the import that records its result.
