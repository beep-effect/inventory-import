---
type: Decision
title: "Enable the merge queue in place after the stack apply stopped"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Enable queue in place (Recommended)"
  - "Repair Alchemy state first"
recommended: "Enable queue in place (Recommended)"
answer: "Enable queue in place (Recommended)"
---

I chose to add the stack's declared merge queue to the existing GitHub ruleset on `main`. The repository transfer sends
requests for the old ruleset address to the same live ruleset ID, so the attempted stack replacement stopped on its
ownership check. Alchemy state repair is separate. The live acceptance criteria from the
[earlier deployment decision](2026-12-03-deploy-the-merge-queue-after-local-proof.md) still apply.

GitHub returned the new `merge_queue` rule on [ruleset 28105025](https://github.com/beep-effect/inventory-import/rules/28105025).
The live readback matched the previous rules and settings with the queue added. Its merge method is `MERGE` and its
grouping strategy is `ALLGREEN`, as the stack declares. The refusal of the conflicting pair and the twenty consecutive
green queue merges are still outstanding.
