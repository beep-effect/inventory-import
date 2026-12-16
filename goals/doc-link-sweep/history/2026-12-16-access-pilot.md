---
type: History
title: Access documentation pilot
description: Coverage, review disagreements and corrections for the first full reading of the access domain.
---

# Access documentation pilot

[Step 1](https://github.com/beep-effect/inventory-import/pull/1984) merged with its hosted CLI
checks passing. The [fixture cases](2026-12-16-review-receipts.md) cover interrupted reads and
invalidation. The pilot uses the [full inventory command](../../../docs/agents.md) on the workstation.
[Subscription selection](https://github.com/beep-effect/inventory-import/pull/2006) let the review
resume after 419 paired verdicts without using API credits.

## Before edits

At `e835f39417`, 132 batches covered 687 items in 130 files with no exclusions. The resumed
pass took 73 minutes 40 seconds. It made 214 calls and reused 50 readings with matching evidence.
Both readers requested edits on 331 items, left 285 standalone, kept 18 and exempted 10.
They differed on 43 items, 41 between Edit and Standalone and two between Edit and Keep.
The report left 374 open and escalated none.

The local copy of the report at `.data/docs/baseline-e835/report.json` preserves both verdicts
and reasons per item. Its SHA-256 is `8a66eba31678910278d3363e584915c10942f78c5dd4435d50c7bb1864a129b4`.

## Corrections awaiting verification

The first edit adds 92 missing directions for 46 schema and encoded input pairs. It preserves
existing pairs. Other links lead from decisions to their checks, events to state changes, delivery
tests to their mailbox and proofs to the decisions under test. The edit incorporates the queries
and in-memory stores added by the time main reached `4f77eb8876`. The earlier report does not
cover those additions. Both readers must check new and changed evidence before closure.
