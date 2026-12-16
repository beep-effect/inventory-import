---
type: History
title: Independent Step 7 rating on isolated staging
description: Five acceptance scores for ed47fc9d4, with independently reconciled inventory evidence and a Result refresh discrepancy.
---

# Independent Step 7 rating on isolated staging

I rated main at `ed47fc9d468499cd6f2b4ee72561e64d37d1437d` against the
[specification](../SPEC.md#acceptance), [plan](../PLAN.md) and
[signed brief](../../../explorations/repository-acceptance/BRIEF.md). I read the candidate source,
queried the hosted logs and compared the saved responses with the candidate CSV. The browser
observations come from the [isolated staging receipt](2026-12-15-step-7-isolated-staging.md).

| Measure | Weight | Score | Deduction |
| --- | --- | --- | --- |
| Architecture and maintainability | 25% | 10/10 | 0 |
| Verification | 25% | 10/10 | 0 |
| Reproducibility and onboarding | 20% | 10/10 | 0 |
| Release confidence | 15% | 10/10 | 0 |
| Documentation and standards | 15% | 10/10 | 0 |

**Weighted score 10/10. Recommend closing Step 7 against the signed acceptance scope.** Track the stale
post-take-back Result tabs as a product defect. This rating uses exact-revision hosted CI as the full gate
under the compute-relief directive. There is no separate local `bun run check:full` result for this rerun.
The main push run reported 23 successful jobs and six skips. The aggregate reported success for the plan,
laws and remaining partitions.
[Main CI](https://github.com/beep-effect/inventory-import/actions/runs/49638622421) ·
[Aggregate](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152890273915)

## Architecture, verification, onboarding and documentation

- **Architecture and maintainability.** The ordinary Review body wires the region's row and group presses
  and history to LiveReview. The queue uses the member client's `DecideGroup` and `DecideRow`, and
  ReviewHistoryAct builds `UndoGroup` from the selected member step and the observed change. LiveReview
  reads `ImportReview` at least as fresh as the command's receipt, then compares the projected rows to
  name the colleague whose change stayed. The fold comparison and Verify guide both describe the former
  behavior as the fallback region's behavior. The modeled case “row 14 stays whole” covers the preserved
  decision and group effect. All 13 cases in the candidate's comparison file passed.
  [Review body](../../../packages/catalog/web/src/Review/ReviewBody.component.tsx) ·
  [Queue](../../../packages/catalog/web/src/Review/LiveReview.atoms.ts) ·
  [Member commands](../../../packages/catalog/web/src/Draft/SendQueuedReviewAct.rules.ts) ·
  [History](../../../packages/catalog/web/src/Draft/ReviewHistoryAct.rules.ts) ·
  [Comparison](../../../packages/catalog/web/test/Review/ReviewModelFold.fold.test.ts) ·
  [Verify](../../../docs/verify.md) ·
  [Hosted fold job](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879644648)
- **Verification.** The candidate's browser job reported “Row 135 was changed by Marcus Oyelaran and
  stays” and passed its checks on both screens after reload. The edited row retains the date and accepted
  category with attribution. The untouched group member loses the category fix. The earlier control on the
  former path lost the date, group effect and attribution on both screens. Suppressing attribution on the
  chosen path also failed the journey. All 54 CheckProfile tests passed. The candidate's selection case
  includes review, draft persistence, migration, sign-in, transitive shared types and the local Worker
  stack, and skips an unrelated ontology edit.
  [Controls](../PLAN.md#step-4-two-reviewers-one-draft) ·
  [Selection test](../../../packages/tooling/tool/cli/test/CheckProfile.test.ts) ·
  [Hosted browser job](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879645229) ·
  [Hosted CLI job](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879645136)
- **Reproducibility and onboarding.** The receipt records the detached fresh clone, Bun 1.4.4 and
  Node 22.23.4, with Node 24.22.2 on PATH for Portless as documented. The frozen install added 1,192
  packages and the dev stack finished with 11 succeeded. I checked the saved install and dev logs.
  Both sample buttons worked in the recorded browser run. The rehearsed recovery and retirement evidence
  remains applicable under Benjamin's decision to count the real re-pins. Candidate CI proved that each
  of the current 18 patches had a failing test when left out alone.
  [Fresh checkout](2026-12-15-step-7-isolated-staging.md#fresh-checkout) ·
  [Local development](../../../docs/local-development.md) ·
  [Re-pin decision](../decisions/2026-12-04-count-the-real-re-pins.md) ·
  [Hosted root laws](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879644765)
- **Documentation and standards.** Both sample files resolve under the candidate README's samples path.
  The fresh checkout's messy review showed 200 rows, 20 automatically fixed values, 24 needing a decision,
  21 unable to import and 155 ready. The clean sample showed all 25 ready. Both agree with the README.
  The candidate's hosted `docs:check` checked 3,413 documents.
  [Root README](../../../README.md#run-it) ·
  [Fresh checkout](2026-12-15-step-7-isolated-staging.md#fresh-checkout) ·
  [Hosted root laws](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879644765)

## Release confidence

The workflow-run deployment was on the same full main SHA. The staging log passed that SHA to
`ci staging-turn`. The **Deploy staging** step ran from 20:41:41 to 20:42:20 UTC, updated both ModelWorker
and Website, and logged five successes. GitHub's main workflow-run history shows this as the only deploy
run created from its trigger through the post-reload inventory read at 20:47:44 UTC.
[Staging job](https://github.com/beep-effect/inventory-import/actions/runs/49642319042/job/152892285820)

I compared the six saved JSON payloads with the CSV blob from the candidate. Its SHA-256 matches the
served-file digest in the receipt. I parsed CSV records, including quoted multiline cells, and kept the
numbering gap at blank record 123. The comparison trims surrounding whitespace on source records 48,
183 and 190. The results below publish counts only.
[Candidate CSV](https://github.com/beep-effect/inventory-import/blob/ed47fc9d468499cd6f2b4ee72561e64d37d1437d/apps/inventory/public/samples/items_messy.csv)

| Evidence | Independent finding |
| --- | --- |
| `baseline.json` | Empty inventory. Every sample SKU was absent. |
| `action2.json` | The confirm response assigns one outcome to each of the 200 source records and matches their SKU and name. It has 155 Created and 45 NotImported, all with reasons. Those exclusions are 24 Decision and 21 Cannot. It records 20 fixes across 17 rows. The browser showed Imported 155, Not imported 45, Already there 0 and All 200. |
| `after.json` | The independent inventory read contains 155 distinct item IDs. The multiset of SKU/name pairs agrees with both the Created outcomes and the source after excluding the same 45 records. The stored item values also agree with the confirm response's item values. The response's `createdIds` are import row identifiers, as the candidate's `Imports.handler.ts` shows. |
| `action3.json` | The response belongs to the same import. It changes precisely the 155 Created rows to TakenBack and preserves all 45 exclusion outcomes and reasons. It reports 155 removed, zero restored and zero kept. The browser receipt records one successful take-back POST after the action became enabled, with no retry. |
| `final.json` and `reloaded.json` | Both are byte-identical to the baseline. By inventory ID and full value, each has zero missing, zero extra and zero changed records. The browser receipt records inventory draining from 155 through 99 to zero. |

The open Result displayed **Taken back 0 / Imported 155** after inventory reached zero, while its heading
and history showed 155 removed. After reload the tabs showed Taken back 155, Not imported 45, Imported 0,
Already there 0 and All 200. This contradicts the [Result standard](../../../docs/standards/after-confirm.md)
while the tab counts are stale. The candidate installs the take-back response in the import view at once
and reads the tab counts through a separate model query. The observations establish the mismatch, and the
capture leaves the precise reason that query stayed stale unresolved.
[Take-back mutation](../../../packages/catalog/web/src/Import/Imports.atoms.ts) ·
[Result read](../../../packages/catalog/web/src/Result/ResultRead.atoms.ts)

I assign **zero deduction** for the tab defect under the signed scope. The release decision calls for the
exact deployed revision, a correct confirm Result reconciled to persisted inventory, a browser take-back
and restoration of baseline IDs and values. All four were demonstrated. The later wait-and-explain
decision adds a usable action after writes finish and a specific explanation if the server refuses.
This run exercised the successful path on the first press. Candidate source routes a refusal through
the import-specific toast and refreshes availability. No refusal occurred to observe in this run.
The tab discrepancy warrants a follow-up that checks on-screen counts after one successful take-back
with the Result left open.
[Signed release scope](../../../explorations/repository-acceptance/DECISIONS.md#2026-11-29--release-acceptance-on-staging) ·
[Wait-and-explain decision](../decisions/2026-12-05-wait-and-explain-take-back.md) ·
[Result action](../../../packages/catalog/web/src/Result/ResultStep.runtime.ts)
