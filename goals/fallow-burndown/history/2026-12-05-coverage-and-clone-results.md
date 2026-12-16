---
type: History
title: Hosted results for catalog coverage and CLI duplicates
description: Compare total-row coverage, transition proof coverage and duplicate groups in the syntax readers and generated tests.
---

# Catalog coverage and CLI duplicate results

## Catalog coverage

The catalog-domain fast suite on `742e49ecc` passed 576 tests. Adding the two total-row fixtures in
`f03ef5c68` raised that to 578. Fallow 3.53.0 measured 2,607 functions with Istanbul coverage in
each revision. The warning at `SheetLayout.rules.ts:546` kept its 5 cyclomatic and 4 cognitive score.
Its coverage rose from 0% to 100% and its measured CRAP fell from 30.0 to 5.0. The total number of
measured catalog functions scoring at least 30 fell from 29 to 28.
[Base report](https://github.com/beep-effect/inventory-import/actions/runs/47522042626/artifacts/15936095334) · [With both fixtures](https://github.com/beep-effect/inventory-import/actions/runs/47522042626/artifacts/15934749672)

The import-removal endpoint at `Imports.handler.ts:1539` measured 7 cyclomatic, 8 cognitive and
56.0 CRAP at 0% coverage in the fast suite. The Istanbul statement and function maps agree that
the generator body was unexecuted. The catalog's model-command tests and the app's HTTP removal
tests exercise different entry points. The fast endpoint fixture at `b243f850b` sends the same
removal first as a viewer, then as an administrator of another organization, and finally twice as the
owning organization's editor. It checks the refusal types and the single resulting removal activity.
[App HTTP removal test](https://github.com/beep-effect/inventory-import/blob/742e49ecc/apps/inventory/test/server/Imports.slow.test.ts#L315-L349)

With the removal fixture the fast suite passed 577 tests. Coverage of the production endpoint rose
from 0% to 37.5%, and measured CRAP fell from 56.0 to 19.0 at the same 7 cyclomatic and 8
cognitive. Both maps measured 2,607 catalog functions. The count at or above 30 fell from 29 to 28.
This comparison used the removal fixture independently of the two total-row tests above.
[Removal fixture coverage](https://github.com/beep-effect/inventory-import/actions/runs/47527480039/artifacts/15936023612).

## Transition rules

On the same main revision, running both the fast and prove projects passed 584 tests in 75 files.
All 161 measured transition functions occurred in both reports. The 19 rows below had 0% V8
coverage and the same measured CRAP in both runs. The prover reads the aggregate source, checks rules
against command paths and checks agreement with executed model behavior. Its passing report supplies
behavior evidence independently of the V8 count for the predicate body. These rows remain visible
in the CRAP inventory, and the functions above 7 cyclomatic remain in the complexity inventory.
[Coverage with proofs](https://github.com/beep-effect/inventory-import/actions/runs/47522123727/artifacts/15935611307) · [Import proof assertions](https://github.com/beep-effect/inventory-import/blob/742e49ecc/packages/catalog/domain/test/Import.prove.test.ts#L26-L60) · [Shared proof checks](https://github.com/beep-effect/inventory-import/blob/742e49ecc/packages/catalog/domain/test/proving.ts#L148-L165)

| Source on `742e49ecc` | Rule or callback | Cyclomatic / cognitive | Measured CRAP |
| --- | --- | ---: | ---: |
| `Group/Group.transition.ts:78` | `AGroupTakenBackStaysTakenBack` | 5 / 2 | 30.0 |
| `Import/Import.transition.ts:87` | `TheRestNameEveryChangeToo` | 5 / 1 | 30.0 |
| `Import/Import.transition.ts:101` | `EveryChangeHasItsOwnNumber` | 6 / 2 | 42.0 |
| `Import/Import.transition.ts:122` | `OnlyAnImportWithAConfirmStandingIsTakenBack` | 5 / 1 | 30.0 |
| `Import/Import.transition.ts:168` | `ATakeBackIsOfEverythingInForce` | 9 / 2 | 90.0 |
| `Import/Import.transition.ts:200` | `<arrow>` | 5 / 2 | 30.0 |
| `Import/Import.transition.ts:217` | `<arrow>` | 5 / 2 | 30.0 |
| `Import/Import.transition.ts:259` | `ASuggestionWritesNothing` | 5 / 2 | 30.0 |
| `Import/Import.transition.ts:303` | `TheMatchingMovesOnlyOnAnOpenImport` | 6 / 1 | 42.0 |
| `Import/Import.transition.ts:316` | `AnImportIsOpenedAgainOnlyByReopen` | 6 / 3 | 42.0 |
| `Import/Import.transition.ts:336` | `OnlyAnImportWithNothingInForceIsRemoved` | 5 / 2 | 30.0 |
| `Item/Item.transition.ts:34` | `ASecondCreateChangesNothing` | 7 / 2 | 56.0 |
| `Item/Item.transition.ts:49` | `AReplaceIsOnlyOfAStoredItemOnTheVersionItNames` | 8 / 6 | 72.0 |
| `Item/Item.transition.ts:76` | `ARestoreIsOnlyOfAnUnchangedItemAndExact` | 8 / 6 | 72.0 |
| `Item/Item.transition.ts:89` | `ARemovalIsOnlyOfAnUnchangedItem` | 5 / 2 | 30.0 |
| `Review/Deciding.transition.ts:272` | `AndWhatWasBelowStaysBelow` | 6 / 4 | 42.0 |
| `Review/Undoing.transition.ts:223` | `NothingIsBelowWhatWasTheLastKept` | 5 / 2 | 30.0 |
| `Review/Undoing.transition.ts:234` | `WhatLiesUnderIsWhatWasRecorded` | 6 / 4 | 42.0 |
| `Review/UndoingGroup.transition.ts:157` | `NobodyUndoesAnotherPersonsGroup` | 8 / 4 | 72.0 |

## CLI duplicate groups

The ontology and idiom suites passed the same 54 tests on `321a62255` and `1684ae64d`.
The workspace went from 213 to 211 groups, 479 to 474 instances, and 6,030 to 6,008 duplicated
lines. The 74-token `dup:15dbe8e2` between the two readers disappeared, along with
`dup:c112a7af` and `dup:ad127772`, both of which included the ontology reader. The 63-token
`dup:aac520b0` between it and the Effect import reader persisted. The later traversal change on
`1d763d2de` still needs its own measurement.
[Base report](https://github.com/beep-effect/inventory-import/actions/runs/47522399250/artifacts/15936010317) · [Shared field readers](https://github.com/beep-effect/inventory-import/actions/runs/47522399250/artifacts/15935626887)

The example and Encoded generators passed 19 tests on both `c87a15a57` and `8dc2e3b1a`.
The workspace went from 213 to 210 groups, 479 to 473 instances, and 6,030 to 5,976 duplicated
lines. The 188-token source-discovery group `dup:e20f194f` disappeared. A 50-token group
`dup:5695e4db` still joins the generators. The shared `generatedTestSources` function measured
2 cyclomatic, 1 cognitive and 2.0 CRAP at 83.3% coverage. Its owner and source selection functions
both measured 1/0 and 1.0 CRAP at 100% coverage.
[Base report](https://github.com/beep-effect/inventory-import/actions/runs/47522807831/artifacts/15935771409) · [Shared source discovery](https://github.com/beep-effect/inventory-import/actions/runs/47522807831/artifacts/15935352767)
