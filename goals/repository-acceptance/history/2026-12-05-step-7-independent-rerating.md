---
type: History
title: Independent Step 7 re-rating after wait and explain
description: Scores for ead925164, with verified import reconciliation and the disabled Take back action that kept Step 7 open.
---

# Independent Step 7 re-rating after wait and explain

I rated `ead92516456581a30a29d8a30565420e6ac8b90d`, the main merge of #1219, against the
[acceptance specification](../SPEC.md#acceptance). I checked the hosted logs, candidate source,
and saved exports from the owner's rerun. The screen observations are from that rerun.
The published receipt at `352c248a4ef0cfa1a493f0e12c1cf51c317563e4` is the evidence under review.
[Candidate PR](https://github.com/beep-effect/inventory-import/pull/1219) ·
[Exact staging receipt](https://github.com/beep-effect/inventory-import/blob/352c248a4ef0cfa1a493f0e12c1cf51c317563e4/goals/repository-acceptance/history/2026-12-05-step-7-after-wait-and-explain.md)

| Measure | Weight | Score | Deduction | Acceptance |
| --- | --- | --- | --- | --- |
| Architecture and maintainability | 25% | 10/10 | 0 | Meets |
| Verification | 25% | 10/10 | 0 | Meets |
| Reproducibility and onboarding | 20% | 10/10 | 0 | Meets |
| Release confidence | 15% | 9/10 | 1 | Open |
| Documentation and standards | 15% | 10/10 | 0 | Meets |

**Weighted score 9.85/10. Step 7 remains open.** The spec requires all five measures to earn 10 individually.
The prior rating awarded 9.5 for release confidence because a second press restored the baseline after an initial
HTTP 409. I deducted one point for this run because the browser path never offered a usable action and all 155
items remained. [Prior rating in #1215](https://github.com/beep-effect/inventory-import/pull/1215) ·
[Historical rating](2026-12-05-step-7-independent-rating.md)

## Candidate gate and the other four measures

The main push CI run reported the exact full SHA and 15 successful jobs, including the aggregate check.
This review uses hosted CI as the full-check gate, as Step 6 and #1215 did. This review has no separate
`bun run check:full` result. [Main CI](https://github.com/beep-effect/inventory-import/actions/runs/47499433263) ·
[Aggregate check](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145613805757)

- **Architecture and maintainability, 10.** The ordinary Review body wires row and group presses to LiveReview.
  ReviewHistoryAct builds group undo from the member's steps, SendQueuedReviewAct sends it, and UndoStays
  names whose edit survived. The fold comparison passed 13 cases on the candidate. The fold test and Verify
  describe the fallback region and modeled review separately.
  [Review body](../../../packages/catalog/web/src/Review/ReviewBody.component.tsx) ·
  [LiveReview](../../../packages/catalog/web/src/Review/LiveReview.atoms.ts) ·
  [ReviewHistoryAct](../../../packages/catalog/web/src/Draft/ReviewHistoryAct.rules.ts) ·
  [SendQueuedReviewAct](../../../packages/catalog/web/src/Draft/SendQueuedReviewAct.rules.ts) ·
  [UndoStays](../../../packages/catalog/web/src/Draft/UndoStays.rules.ts) ·
  [Verify](../../../docs/verify.md) ·
  [Fold job](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145609893240)
- **Verification, 10.** The candidate's two-reviewer job printed “Row 135 was changed by Marcus Oyelaran and stays”
  and passed after both screens reloaded. The historical failing controls still supply the regression comparison.
  All 39 CheckProfile cases passed. The selection case covers review, persistence, migration, sign-in and transitive
  shared types, and skips an unrelated ontology edit. The scope here is collaborative review undo.
  [Two-reviewer job](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145609893177) ·
  [Failing controls](../PLAN.md#step-4-two-reviewers-one-draft) ·
  [CLI job](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145609893216)
- **Reproducibility and onboarding, 10.** The rerun's detached fresh clone used Bun 1.4.4 and Node v22.23.4.
  Frozen install installed 601 packages. Dev applied 24 local migrations and started the Website at 1337 and
  ModelWorker at 1338 with `Done: 8 succeeded (5.9s)`. Dana Whitfield opened both shipped samples. The recorded
  repin and recovery evidence still counts under Benjamin's decision. The candidate root job reported
  `patches:prove OK` for all 11 patches, each with a failing test when left out.
  [Repin decision](../decisions/2026-12-04-count-the-real-re-pins.md) ·
  [Root laws](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145609893191)
- **Documentation and standards, 10.** Both CSVs resolve from the root README's samples directory. The messy
  review displayed 200 rows, 20 automatically fixed values, Needs a decision 24, Cannot import 21 and Ready 155.
  The fixed values appear across 17 rows. The clean sample showed 25 rows, Needs a decision 0 and Ready 25.
  The README counts agreed. Hosted `docs:check` passed over 2,007 documents, with 2,001 checked against their
  type schemas. [Root README](../../../README.md) ·
  [Root laws](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145609893191)

## Release confidence, 9/10

The Staging job checked out `ead925164`, passed the full SHA to `ci staging-turn`, and ran **Deploy staging**
from 09:00:13 to 09:00:35 UTC. It logged `[Website] updated`, `[ModelWorker] noop` and `Done: 1 succeeded`.
The earlier job guarded `f74d5dfe7`. The saved origin reads at 09:01:11 and 09:03:44 agree on the entry and
both chunk hashes and include the new wait sentence. The ModelWorker observation is the deploy log's
`noop`. The receipt contains no independent hash from that Worker.
[Candidate staging job](https://github.com/beep-effect/inventory-import/actions/runs/47501480270/job/145616275255) ·
[Earlier staging job](https://github.com/beep-effect/inventory-import/actions/runs/47499557093/job/145610264788)

| Observation | Recorded result |
| --- | --- |
| Baseline | Acceptance (test), admin session. Unpaged inventory GET HTTP 200 at 09:01:14 UTC, zero items, so none of the sample's 192 distinct SKUs were present. |
| Confirm | Browser used the shipped 200-row sample as supplied. One commit POST returned HTTP 200 for `73e71670-4eef-4894-8b96-ab6dc07fe97d`. Result showed Imported 155, Not imported 45, Already there 0 and All 200. The 45 were 24 needing a decision and 21 that could not import. |
| Independent inventory | HTTP 200 at 09:02:25 UTC. The 155 stored items had distinct IDs. The candidate CSV and saved commit response assigned all 200 records one outcome apiece. Each of the 45 exclusions matched its source SKU and name and had a reason. The stored SKU/name pairs matched both the 155 remaining source rows and the 155 created Result rows, including multiplicity. |
| Take back | At 09:02:25 UTC the button was disabled with “Checking whether this import can be taken back.” The 90-second enabled-button wait timed out, and at 09:04:23 the screen still showed the same message. Zero Take back POSTs means there is no response status, refusal body or retry result. |
| Final inventory | HTTP 200 at 09:03:44 UTC. I compared the saved payloads. All 155 full records equaled the post-confirm read. Against baseline, zero missing IDs, 155 extra IDs and zero changed values. |

The admin could confirm the import and account for every row, then had no usable way to reverse it from the Result.
The four hosted Take Back Availability cases passed, including a case that expects a successful result marked
`waiting` to remain `Checking`. In the candidate, the live watch uses a streaming Effect atom. Effect 4.2.0
`makeStream` sets `waiting: true` on each emitted success while the stream is open, and the Result gate returns
`Checking` before inspecting a successful snapshot carrying that flag. This is a code path that can produce the
observed symptom. The capture logged socket opens and the UI state. It contains no decoded WebSocket frame
evidence for the model's write state, change number or emitted snapshots.
[Availability rule](../../../packages/catalog/web/src/Result/ResultStep.rules.ts) ·
[Watch setup](../../../packages/catalog/web/src/Result/ResultStep.atoms.ts) ·
[Streaming atom](../../../packages/client/src/Model.atoms.ts) ·
[Catalog screens job](https://github.com/beep-effect/inventory-import/actions/runs/47499433263/job/145609893094)

Step 7's take-back criterion remains open with the acceptance implementer and independent reviewer named in the
plan. Closing evidence requires a candidate served by staging on which the browser completes Take back and an
independent inventory read matches baseline IDs and values. [Step 7 plan](../PLAN.md)
