---
type: History
title: "Step 11 retained census review"
description: The retained census rows and their reasons, the nine rows still due to move, and how the earlier rehearsal counts reconcile with the census.
---

# Step 11 retained census review

The census on `main` at `897273c24` has 622 moved rows and 413 kept. The prior step 11 branch recorded two changes
that had already landed in code. Catalog-domain row 163 now checks the spreadsheet kind against its format.
Catalog-host row 3 uses the domain's `DraftHead` instead of checking the empty JSON sentinel in the adapter.
Recording these two moves leaves 624 moved, 411 kept and zero rows in the `open` state across 22 repository census
files. Each kept row has text in its **Why kept** cell. The [20 kit rows](../census/beep-effect.md) are listed
separately in [package quality loop](../../package-quality-loop/beep-effect.md).

Benjamin received the 420-row list at `5acc74268` in the dialog where he
[chose to move 18 rows before closing](../decisions/2026-12-03-move-the-18-first.md).
[#739](https://github.com/beep-effect/inventory-import/pull/739) moved five contract makers.
[#740](https://github.com/beep-effect/inventory-import/pull/740) moved four rows by making the page's member key
an Option. Comparing the two lists by package and row number shows exactly those nine removals. All 411 reasons
match the ones in the original list. Nine catalog-domain rows are still marked kept in the census pending their
migration after [UI Grammar step 12](../../ui-grammar/PLAN.md). The other 402 are the retained review set.

The group headings summarize the reasons. The package links lead to the numbered rows and their exact text.
The review set includes the accepted lock dispositions. [Families A, C, D and H](../decisions/2026-12-02-step-9-lock-families-a-c-d.md),
[family B](../decisions/2026-12-03-family-b-kept-out.md) and [families E to G](../decisions/2026-12-03-close-with-e-g-kept.md).

On `897273c24`, the unions law reports zero places and Git tracks no unions ledger. The unions, switch and edit
hook tests passed (24 tests). The member-key tests passed (15 tests). The red root-law job on #740 reported
plan-law changes under `ci-speed` and `merge-conflicts`. The combined check failed because it required that job.

411 rows are marked kept in 21 census files, including the nine due to move.

| Reason | Lines |
| --- | --- |
| The lock: family C kept out, because the prover does not read the seal's pattern check | 3 |
| The lock: family B kept out, because it fails its proofs (Benjamin, 2026-12-03) | 4 |
| The lock: families E to G, kept for Benjamin's later round (2026-12-03) | 4 |
| The lock: family H, as it is (Benjamin, 2026-12-02) | 6 |
| The lock: step 9 moved part of the line, and no family names the rest | 8 |
| Still due to move after UI Grammar step 12 | 9 |
| Left to another goal's open work on the same code (ui-grammar steps 12 and 13, alchemy-domain-uptake's web-19) | 15 |
| A decision keeps the shape (schemas admitting impossible states; the `Field` registry) | 6 |
| The model prover reads it only as written | 7 |
| A synchronous place where a sync codec is refused (`schemaSync`, Vite's config) | 36 |
| `unchecked:check` refuses the move | 1 |
| A reader the defaults law exempts (decision 3) | 84 |
| A codec would only wrap the function (the orchestrator's choice, the CLI) | 19 |
| A printed, compared or read shape, or a sentence the person reads, kept as the script had it (the orchestrator's choice, the CLI) | 11 |
| A stored shape or a storage port, kept as stored | 52 |
| A shape kept in the browser | 9 |
| An outside library's or tool's shape | 12 |
| Nothing to refuse: a total derivation or a check already made | 10 |
| Not a finding: the premise was wrong | 12 |
| Written once, with no second reader | 5 |
| Each its own reason | 98 |

## The lock: family C kept out, because the prover does not read the seal's pattern check (3)

- [catalog-domain](../census/catalog-domain.md): 16, 160, 162

## The lock: family B kept out, because it fails its proofs (Benjamin, 2026-12-03) (4)

- [catalog-domain](../census/catalog-domain.md): 101, 117, 126, 161

## The lock: families E to G, kept for Benjamin's later round (2026-12-03) (4)

- [catalog-domain](../census/catalog-domain.md): 121, 122, 123, 138

## The lock: family H, as it is (Benjamin, 2026-12-02) (6)

- [catalog-domain](../census/catalog-domain.md): 15, 18, 19, 37, 77, 116

## The lock: step 9 moved part of the line, and no family names the rest (8)

- [catalog-domain](../census/catalog-domain.md): 17, 21, 38, 39, 41, 43, 61, 115

## Still due to move after UI Grammar step 12 (9)

- [catalog-domain](../census/catalog-domain.md): 1, 2, 106, 120, 124, 128, 132, 137, 144

## Left to another goal's open work on the same code (ui-grammar steps 12 and 13, alchemy-domain-uptake's web-19) (15)

- [app-inventory](../census/app-inventory.md): 32
- [catalog-web](../census/catalog-web.md): 6, 8, 9, 69, 71, 72, 76, 77, 79, 82, 94, 104, 105
- [foundation-ui-system-ui](../census/foundation-ui-system-ui.md): 3

## A decision keeps the shape (schemas admitting impossible states; the `Field` registry) (6)

- [catalog-contract](../census/catalog-contract.md): 1, 13
- [catalog-domain](../census/catalog-domain.md): 5, 6
- [catalog-host](../census/catalog-host.md): 14, 19

## The model prover reads it only as written (7)

- [catalog-domain](../census/catalog-domain.md): 52, 53, 54, 55, 56, 57, 58

## A synchronous place where a sync codec is refused (`schemaSync`, Vite's config) (36)

- [app-inventory](../census/app-inventory.md): 53, 54
- [app-model](../census/app-model.md): 1
- [catalog-contract](../census/catalog-contract.md): 2, 9, 16
- [catalog-domain](../census/catalog-domain.md): 31, 51, 71, 107, 139, 141
- [catalog-web](../census/catalog-web.md): 2, 16, 33, 38, 48, 50, 90, 91, 109, 114, 116
- [client](../census/client.md): 13
- [review](../census/review.md): 1, 21, 22, 33, 44
- [tooling-tool-cli](../census/tooling-tool-cli.md): 60, 75, 120, 122, 125, 126, 393

## `unchecked:check` refuses the move (1)

- [catalog-web](../census/catalog-web.md): 19

## A reader the defaults law exempts (decision 3) (84)

- [catalog-contract](../census/catalog-contract.md): 14, 15
- [catalog-domain](../census/catalog-domain.md): 3, 4, 7, 8, 9, 11, 70, 79, 80, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 93, 94, 95, 96, 97, 99, 103, 104, 108, 109, 111, 127, 130, 131, 134, 135, 136
- [catalog-web](../census/catalog-web.md): 11, 14, 55, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 81, 83, 84, 85, 86
- [foundation-modeling-xlsx](../census/foundation-modeling-xlsx.md): 11, 12, 13, 15, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 32, 33, 34, 35, 36, 37, 38, 39, 40
- [review](../census/review.md): 14

## A codec would only wrap the function (the orchestrator's choice, the CLI) (19)

- [tooling-tool-cli](../census/tooling-tool-cli.md): 33, 51, 53, 54, 56, 86, 87, 98, 147, 174, 199, 244, 260, 301, 315, 317, 334, 353, 425

## A printed, compared or read shape, or a sentence the person reads, kept as the script had it (the orchestrator's choice, the CLI) (11)

- [tooling-tool-cli](../census/tooling-tool-cli.md): 9, 11, 15, 16, 20, 70, 82, 107, 146, 307, 380

## A stored shape or a storage port, kept as stored (52)

- [app-inventory](../census/app-inventory.md): 4, 11
- [catalog-contract](../census/catalog-contract.md): 4, 20, 21
- [catalog-domain](../census/catalog-domain.md): 25, 34, 42, 62, 74, 81, 148, 150, 155
- [catalog-host](../census/catalog-host.md): 4, 13, 25, 26, 28
- [catalog-web](../census/catalog-web.md): 1, 4, 28, 36, 41, 47, 52, 53, 70, 73, 74, 78, 80, 89, 100, 101, 118, 119, 120
- [review](../census/review.md): 23
- [tooling-tool-cli](../census/tooling-tool-cli.md): 17, 24, 79, 88, 117, 182, 340, 394, 404, 405, 417, 422, 424

## A shape kept in the browser (9)

- [access-domain](../census/access-domain.md): 1
- [app-inventory](../census/app-inventory.md): 8
- [catalog-web](../census/catalog-web.md): 3, 30, 34, 40, 96, 108
- [foundation-ui-system-ui](../census/foundation-ui-system-ui.md): 7

## An outside library's or tool's shape (12)

- [access-host](../census/access-host.md): 3
- [access-web](../census/access-web.md): 8
- [catalog-web](../census/catalog-web.md): 20, 21, 22, 23, 24, 54
- [client](../census/client.md): 4
- [foundation-ui-system-ui](../census/foundation-ui-system-ui.md): 9, 10
- [tooling-tool-cli](../census/tooling-tool-cli.md): 268

## Nothing to refuse: a total derivation or a check already made (10)

- [app-inventory](../census/app-inventory.md): 1, 15, 19, 29, 30, 43
- [catalog-host](../census/catalog-host.md): 9, 10, 35
- [catalog-web](../census/catalog-web.md): 75

## Not a finding: the premise was wrong (12)

- [access-host](../census/access-host.md): 1
- [app-inventory](../census/app-inventory.md): 14
- [app-model](../census/app-model.md): 3
- [catalog-contract](../census/catalog-contract.md): 6
- [catalog-domain](../census/catalog-domain.md): 36, 63
- [catalog-web](../census/catalog-web.md): 56, 88, 111, 122
- [ontology](../census/ontology.md): 14, 18

## Written once, with no second reader (5)

- [catalog-domain](../census/catalog-domain.md): 76, 78, 143
- [catalog-web](../census/catalog-web.md): 18
- [ontology](../census/ontology.md): 12

## Each its own reason (98)

- [app-inventory](../census/app-inventory.md): 36, 39, 44, 46, 49
- [catalog-contract](../census/catalog-contract.md): 11
- [catalog-domain](../census/catalog-domain.md): 12, 13, 14, 110, 140, 142, 145, 146, 164
- [catalog-host](../census/catalog-host.md): 1, 2, 31
- [catalog-web](../census/catalog-web.md): 17, 25, 39, 46, 51, 57, 87, 92, 93, 95, 98, 99, 102, 106, 107, 113, 123
- [client](../census/client.md): 5
- [drivers-better-auth](../census/drivers-better-auth.md): 3, 4
- [drivers-openrouter](../census/drivers-openrouter.md): 2
- [foundation-modeling-vocabulary](../census/foundation-modeling-vocabulary.md): 1, 2, 3, 5, 7, 8
- [foundation-primitive-observability](../census/foundation-primitive-observability.md): 2, 5
- [foundation-ui-system-form](../census/foundation-ui-system-form.md): 2
- [infra](../census/infra.md): 4, 5, 11, 12
- [ontology](../census/ontology.md): 11, 15, 16
- [review](../census/review.md): 39
- [tooling-tool-cli](../census/tooling-tool-cli.md): 4, 77, 108, 150, 173, 179, 186, 192, 198, 217, 224, 232, 243, 246, 251, 253, 254, 263, 265, 269, 271, 272, 274, 286, 289, 290, 297, 302, 303, 305, 306, 313, 318, 329, 338, 339, 363, 381, 388, 401, 409, 414
