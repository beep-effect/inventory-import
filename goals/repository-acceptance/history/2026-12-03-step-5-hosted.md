---
type: History
title: "Hosted import and take-back in Acceptance (test)"
description: The staging revision, row counts, independent inventory reads and take-back for step 5.
from: goals/repository-acceptance
---

# Hosted import and take-back, 2026-12-03

Staging ran `a18e795519449f645228a52ae0ff924c89caedb4`.
The [Staging job](https://github.com/beep-effect/inventory-import/actions/runs/47153879429/job/144422473689)
logged that SHA as `CHECKED` and completed “Deploy staging”. It was still the latest staging deploy after take-back.
The shipped [sample](../../../apps/inventory/public/samples/items_messy.csv) matched that revision.

## Baseline and review

I entered the Acceptance Admin email on the sign-in form and pasted its password using the
[chosen login](../decisions/2026-12-03-acceptance-admin-login.md). The session reported `ready` and listed only
“Acceptance (test)”. The screen showed “Acceptance Admin” and “Admin”. The authenticated headless browser read
`GET /api/v1/items` before opening the sample. It returned an empty list, so every sample SKU was absent.

I pressed “Use items_messy.csv” and left every row as supplied. Review showed “200 rows read” and “20 values fixed
for you”. Ready 155, Needs a decision 24 and Cannot import 21 accounted for all 200. Left out and Already there
were each zero by reconciliation. Review displayed the three nonzero counts. The confirm dialog read “Import 155
items?” and grouped the ready rows as “Fixed by a rule” 17 and “Unchanged from the file” 138.

## Result and take-back

I pressed “Import 155, skip 45”, then “Import 155 items”. At 10:45 AM Central, Result showed “Imported
items_messy.csv”, Not imported 45, Imported 155, Already there 0 and All 200. Row 19, Copper Stool, read
“Quantity on hand \"12.5\" is not a whole number.”

“Download 45 not imported” returned 45 distinct source row numbers. Each matched the source SKU and carried a
reason. A second authenticated inventory read returned 155 items. Comparing SKU and name with the remaining
155 source rows, including multiplicities, gave zero missing and zero extra pairs.

I pressed “Take back this import”. The dialog read “This removes the 155 items that items_messy.csv created.”
I pressed “Take back 155 items”. At 10:46 AM Central, Result read “Took back items_messy.csv” and “removed 155
items”. The tabs read Taken back 155, Not imported 45, Imported 0, Already there 0 and All 200. The final
inventory read returned the same empty list as the baseline, with zero missing IDs, extra IDs or changed values.
