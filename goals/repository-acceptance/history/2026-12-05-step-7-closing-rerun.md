---
type: History
title: Closing-revision acceptance rerun
description: Fresh-clone quick start and the staged import and take-back at bde4b2ac8, including the first take-back conflict.
---

# Closing-revision acceptance rerun, 2026-12-05

The candidate is `bde4b2ac89b876c80f31b28617141f03f9efd411`, the main merge of
[#1161](https://github.com/beep-effect/inventory-import/pull/1161).

| Acceptance item | Result |
| --- | --- |
| Hosted CI and staging deployment | Passed on the candidate. |
| Fresh-clone quick start and README review counts | Passed. |
| Both shipped samples and documentation check | Passed. |
| Staging baseline, unchanged sample, confirmed import and independent reconciliation | Passed. |
| Staging take-back | Failed on the first attempt (HTTP 409). Passed on retry (HTTP 200) and restored the baseline. |
| Pin rehearsal | Covered by [Benjamin's real re-pin decision](../decisions/2026-12-04-count-the-real-re-pins.md). |
| Final rating | Not checked by the implementer. The reviewing agent rates the evidence and decides whether the take-back conflict leaves a deduction. |

## Revision checks

`gh run view 47475316078 --json headSha,status,conclusion,jobs` reported the candidate SHA,
`completed` and `success`. All 15 jobs succeeded, including the full roll-up, the two-reviewer
journey, the model comparison and the root laws.
[CI](https://github.com/beep-effect/inventory-import/actions/runs/47475316078)

The two-reviewer job printed "Row 135 was changed by Marcus Oyelaran and stays" and
`two-reviewers OK  both screens after the reload show the chosen behaviour`. The model job replayed
cache key `68109d31936c4e6d`, including 13 passing cases in `ReviewModelFold.fold.test.ts`.
The root laws printed `patches:prove OK  10 patches: each one's test fails with that patch alone left out`.
[Two reviewers](https://github.com/beep-effect/inventory-import/actions/runs/47475316078/job/145533252082) ·
[Model comparison](https://github.com/beep-effect/inventory-import/actions/runs/47475316078/job/145533252479) ·
[Root laws](https://github.com/beep-effect/inventory-import/actions/runs/47475316078/job/145533252274)

`gh run view 47476075280 --job 145535734805 --log` showed the Staging job checking out
`bde4b2ac8` and the staging guard printing the full candidate SHA as `CHECKED`. The deploy log showed
`[Website] updated` and `Done: 1 succeeded (10.0s)`. GitHub reported `Deploy staging` and the
Staging job as `success`, with the job completed at 03:59:23 UTC. The Deploy run's top-level
`headSha` is `1ac8f3083…`, the workflow revision. The job's checkout and guard identify the deployed
revision. The before and after `gh run list -w Deploy -b main -e workflow_run` reads showed no newer
staging run during the journey.
[Staging job](https://github.com/beep-effect/inventory-import/actions/runs/47476075280/job/145535734805)

## Fresh-clone quick start

I cloned the repository into a new directory under the worktree's ignored `.scratch/` and checked
out the candidate detached. `git rev-parse HEAD` returned the candidate SHA, `bun --version` returned
`1.4.4`, and `node --version` returned `v22.23.4`. `bun install --frozen-lockfile` exited 0 and
reported `601 packages installed [4.03s]`, plus two blocked postinstalls. `bun run dev` applied 23
local migrations, reported the test accounts ready and served the ModelWorker at
`http://localhost:1338` and the Website at `http://localhost:1337`. The stack printed
`Done: 8 succeeded (22.3s)`.

The root README's two paths resolved to [items_messy.csv](../../../apps/inventory/public/samples/items_messy.csv)
and [items_clean.csv](../../../apps/inventory/public/samples/items_clean.csv). In headless Chromium
159.0.8154.6, I opened the Website address and read "Dana Whitfield", "Example Works (test)" and
"Admin". Upload offered both sample buttons and links to `/samples/items_messy.csv` and
`/samples/items_clean.csv`.

I pressed "Use items_messy.csv". Review read "200 rows read · 20 values fixed automatically",
"Needs a decision 24", "Cannot import 21", "Ready 155", "All 200" and "Import 155, skip 45".
The README says "20 values fixed for you". The count matched and the screen wording differed.
I pressed "20 auto-fixed" and read the auto-fixed view with 17 items. I returned to Import, pressed
"Use items_clean.csv" and read "25 rows read", "Needs a decision 0", "Ready 25", "All 25" and
"Import 25 items".

`bun run beep docs check` exited 0 on the candidate. It reported `docs:check OK` for 1,873
documents and held 1,867 typed documents to their schemas.

## Staging import and take-back

I entered the Acceptance Admin email, pasted the password from the `op` shim and pressed "Sign in".
The headless screen showed "Acceptance (test)", "Admin" and "Acceptance Admin". The authenticated
session reported `Ready` and listed only Acceptance (test). The unpaged authenticated
`GET /api/v1/items` returned HTTP 200 and zero items. The CSV had 200 data rows and 192 distinct
nonblank SKUs after trimming and ignoring case. None were in the baseline. The staged sample returned
HTTP 200 and matched the candidate file byte for byte.

I pressed "Use items_messy.csv" and left the rows as supplied. Review showed 200 rows and 20
automatic fixes. It offered "Import 155, skip 45", with 24 needing a decision and 21 that could
not import. I pressed that button and then "Import 155 items". The remaining confirmation text was
not seen on screen. At 04:03 UTC Result read "Imported items_messy.csv", "20 values fixed for you
in 17 rows", "Not imported 45", "Imported 155", "Already there 0" and "All 200". Row 19, Copper
Stool, said `Quantity on hand "12.5" is not a whole number.`

I pressed "Download 45 not imported". The download gave 45 distinct CSV record numbers, including
the header in the count. All 45 SKUs matched the source rows and every row had a reason. The
independent inventory read returned 155 records. A comparison by SKU and name, counting repeated
pairs, found zero missing and zero extra pairs against the other 155 source rows.

For import `2bd5028b-8cbd-4ae8-bc26-b8d044fa0075`, I pressed "Take back this import". The dialog
said "This removes the 155 items that items_messy.csv created." I pressed "Take back 155 items".
The browser recorded HTTP 409 for the take-back POST. After a 60-second wait, the screen still
showed "Imported items_messy.csv" and the independent read still returned 155 items. The first
response's explanation was not seen on screen.

I pressed the same two buttons again on the same Result. The screen showed "Taking back" while
the request ran. The browser recorded HTTP 200 for the retry. At 04:05 UTC the screen read "Took
back items_messy.csv", "removed 155 items", "Taken back 155", "Not imported 45", "Imported 0",
"Already there 0" and "All 200". The final unpaged inventory read returned zero items.
Comparing final records to the baseline by ID and full stored value returned zero missing IDs,
zero extra IDs and zero changed values.
