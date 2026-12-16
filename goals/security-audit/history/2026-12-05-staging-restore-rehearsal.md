---
type: History
title: Isolated staging restore rehearsal
description: The D1 restore receipt, the two source namespaces with stored objects, and the outstanding model continuity proof.
---

# Isolated staging restore rehearsal

Benjamin assigned the rehearsal to SECURITY_AUDIT (2) on December 5. The legacy stage continues to serve the application. The recovery operator retains the one existing Acceptance (test) import for Step 7.

## D1 receipt

At 12:54:58 UTC on December 5, the operator finished reading back the isolated rehearsal database. The source site's Worker and the source model Worker both identified the same legacy staging D1. The operator compared its time-travel bookmark before and after reading its schema and data. The bookmark held throughout. Read-only queries kept the live database available.

| Checked on the isolated copy | Result |
| --- | --- |
| Logical tables, including the search table and migration ledger | All 37 matched the source |
| Rows, including the search rows and ledger | All 5,653 matched across every selected column and row ID |
| Applied migration records | All 24 matched |
| Rows too large for a single SQL text statement | All 16 were reassembled and matched |
| Foreign key violations | 0 |
| Existing Acceptance import | One matching batch, 155 distinct stored item IDs and 155 corresponding projected rows |
| Result | All 200 row outcomes matched: 155 imported and 45 not imported. The original receipt's review read Ready 155, Needs a decision 24 and Cannot import 21 |

The content comparison included schema definitions, seed and account rows, upload and import chunks, and D1 projection markers. It excluded provider internals and SQLite's physical search-index backing tables. The [original acceptance receipt](../../repository-acceptance/history/2026-12-05-step-7-after-wait-and-explain.md) identifies the import and its independent SKU and name reconciliation. The operator retains the detailed aggregate receipt privately.

## Model continuity and release status

The provider listed 1,227 catalog objects, including 1,140 with stored data, and five usage objects, including four with stored data. These figures describe source inventory. The catalog and usage models keep command receipts and pending work in object-private KV. The Alchemy runtime also uses SQL tables and native alarms. A D1 copy cannot establish continuity for those objects.

Benjamin authorized preparing the private source snapshot and isolated restore code for hosted review before a later live Worker rollout. The protected staging activation variable remains absent. The isolated D1 has no application binding. There is no executed isolated application deployment, model continuity receipt or Step 7 release in this rehearsal.
