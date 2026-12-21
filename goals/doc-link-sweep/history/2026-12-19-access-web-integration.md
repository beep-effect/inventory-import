---
type: History
title: Access web verification and merge
description: Final paired readings and comparison of the merged access web files with the reviewed revision.
---

# Access web verification and merge

[PR #2163](https://github.com/beep-effect/inventory-import/pull/2163)
passed all four required checks at `1405a58ec6`. Both merge queue runs
passed at [`28d986d6d7`](https://github.com/beep-effect/inventory-import/commit/28d986d6d787e6850c9849f25c7d7035a5a19a7c)
after [PR #2172](https://github.com/beep-effect/inventory-import/pull/2172)
supplied the missing Fallow verdict on main.

The [last four findings](2026-12-18-access-web.md#reread-at-38b89ed8b7)
cleared. In 21 minutes and 7 seconds the review covered 1,012 items with
16 new readings and 444 reused. Both verdicts and the block hash matched
for every item. No findings, escalations or missing required directions
remained. All 367 source and target hashes matched the merged files.

The final report has SHA-256
`c54eb71cb6dfa9b68bd0dcaed6e0e0195d3fa75fc72eba8ab3ca618d145ab023`.
The verified local archive has SHA-256
`f57737085672c58ac769021cd9f0569bbb837fd260388f4e701e753a45a37acd`.

## Inventory at the merge

The refreshed inventory covers 56,846 items in 7,233 modules across 120
owners, with 133 exclusions. All 1,012 access web IDs and UTF-16 ranges
match the reviewed blocks across 228 modules. No access web batch needs
a refresh at this revision.

The [earlier reconciliation](2026-12-18-access-host-integration.md#inventory-at-the-merge)
still applies to access domain, contract and host. Their changed sources
and targets affect 38, four and one previously reviewed batches respectively.
Final reconciliation must also include both new CodeKind declarations
and the new host comment in TrialSignIn.route.ts.

The only new module since `b756606f72` is
`apps/inventory/test/server/ItemQueries.slow.test.ts`. The same four
companion alias diagnostics remain in the Bombadil import screen
scratchpad. They belong to the root review.

The agent briefings host review starts with nine items in six modules.
