---
type: Plan
title: doc-link-sweep plan
description: Sequence, dependencies and progress for doc-link-sweep.
---

# doc-link-sweep

The [specification](SPEC.md) gives the proof for each step in order.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Add full-inventory input and resumable receipts | doc-link-law | done |
| 2 | Pilot on the access domain | 1 | done |
| 3 | Review all package and root batches | 2 | done |
| 4 | Retire the transition | 3 | done |

## What landed

The [receipt fixtures](history/2026-12-16-review-receipts.md) and [access pilot](history/2026-12-16-access-pilot.md)
established how to resume a review and verify a correction. The [access reread](history/2026-12-17-access-integration.md#verification-after-the-six-edits)
matched both verdicts for all 800 items. The [agent briefings host](history/2026-12-20-agent-briefings-host.md#verification-at-ceca3e5d80)
also had a paired reading before the later witness edits.

The [package merges](history/2026-12-22-package-merges.md), [table-schema pilot](history/2026-12-22-table-schema-pilot.md)
and five waves brought the required directions to zero in the editable inventory. The [absolute check](history/2026-12-24-absolute-check.md)
landed before the last review records were reconciled. It checks the current workspace without a merge base.
The frozen copies of deployed callers stay visible as named exclusions.

## Closing note

The [final reconciliation](history/2026-12-24-final-reconciliation.md) accounts for the last eight
packages. Both readers accepted all 183 final blocks. The hosted workspace check found no missing
directions after those corrections merged into the sweep branch.

The two checks answer different questions. The inventory can prove that a link reaches its companion.
Readers caught claims that went beyond the code, including a test described as a round trip when it
only encoded a value. Keeping the block hash with each verdict let us revisit changed wording while
retaining both readings of text that stayed the same.
