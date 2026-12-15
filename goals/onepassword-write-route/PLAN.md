---
type: Plan
title: "1Password write route, plan"
description: The steps and current status of 1password write route.
---

# Plan

The [specification](SPEC.md) gives acceptance. The [brief](../../explorations/agent-autonomy/BRIEF.md) gives the sketch.
Use one pull request per repository step and record it here. Where a row covers more than one repository, land each
repository's change in its own pull request in the stated order. For a home file that no repository owns, edit in
place with a dated backup, except for the obsolete credential backup slated for deletion.

| # | Repository or location | Step | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Home directory | Delete the local helper and remove its references in shim, doctor, doctor library and installer lifecycle. Rewrite unmarked instructions and Claude memories. Retire runnable handoffs and delete the pre-write-scope backup. | Started | done |
| 2 | beep-effect | Rewrite the shared block and re-project it. Change vault-layout apply, GitHub App mint, their tests and the runbooks. | 1 | done |
| 3 | DankStation Ops | Reconcile source-of-truth copies against the installed tools, update tracked owners where they exist, and change provisioning scripts, tests and shared skills. Keep dated evidence. | 2 | done |
| 4 | Inventory Import | Update the downstream block, CLAUDE.md Sign-ins, infra setup command, rules and tests, docs/releasing.md and active plans. | 3 | done |
| 5 | Other projects | Update each tracked owner identified in report 03, including AI hub and Sutton. Reconcile live generated memory through its owner. | 4 | done [Merge receipts](history/2026-12-14-step-5-merge-receipts.md) |
| 6 | Inventory Import | Record the closing search of the three repositories and harness config, list frozen and dated matches, and record any sessions restarted after confirming token inheritance. | 5 | done [Closing inventory](history/2026-12-15-closing-inventory.md) |

The [Step 5 receipt](history/2026-12-14-step-5-merge-receipts.md) records the two remaining merges and the
acceptance checks still open for goal closure. The [closing inventory](history/2026-12-15-closing-inventory.md)
settles the search and delivery check; Benjamin scoped the beep-effect model check to this goal's part
([decision](../../explorations/agent-autonomy/decisions/2026-12-15-the-model-check-box-covers-this-goal-only.md)).

Closed on 2026-12-15: every acceptance box is checked and the specification is done.
