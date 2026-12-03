# identity:fix, measured

Run on 2026-12-03 at commit `7adebfed` (branch `identity/exploration`, its working tree as it stood), with
`identityFix.ts` of this folder and the law of `../law/` (`readPackage`, unchanged). The runner was a throwaway file in
the session's scratch folder, outside the repository: for each owned workspace (the census's 30: the four vendored
kit packages and `packages/patches` left out) it read every `.ts`/`.tsx`/`.mts`/`.cts` file git lists under
`<workspace>/src/` or `<workspace>/<folder>/src/`, ran the law, ran `fixPackage`, ran the law on the result, ran the fix
a second time, and wrote the fixed files to a folder outside the repository. 1,501 files.

## How to read the numbers

- **before**: the law's findings on the code as it is, every package read as if covered (the census's 2,528).
- **law: mechanical**: how many of those the law itself marks as writable by a fix (the census's 2,363).
- **after**: the law's findings on the fixed code. The law as written finds the composer's import by the end of its
  path (`internal/identity`), so in a file of `src/internal/` the import `./identity.ts` is not seen and every
  declaration of that file is reported as unnamed: 94 false findings in nine packages (catalog/web 37, catalog/host 24,
  csv 14, ontology 7, xlsx 5, access/domain 2, access/host 2, openrouter 2, infra 1). **after** is counted with those
  files' import spelled `../internal/identity.ts` for the law only (the same file); the law as written gives 252.
- **cleared**: before less after. It can pass the law's mechanical count: the law marks a hand-written `identifier:`
  as for a person, and the fix moves it into the composer keeping the name written.

## The two packages asked for

### packages/kernel

| | |
| --- | --- |
| src files | 17, of which 15 changed, and `internal/identity.ts` rewritten |
| findings before | 45 (R0 1, R1 13, R3 31), all marked mechanical by the law |
| findings after | 1 |
| cleared | 44, **97.8%** |
| left by the fix with a note | 0 |
| second run | changes nothing |
| type-check | **clean**: the fixed `src` is in `fixed/kernel/src/`, its `internal/identity.ts` taking `make` from the experiment's `Identity.ts`; `bun run scratch:check` passes, the Effect diagnostics included |

The one finding left:

| where | rule | why a person settles it |
| --- | --- | --- |
| src/Text.schema.ts:95 | R5 | `S.annotateEncoded($I.named("Instant", ...))` names the wire side with the name `$I.annotate("Instant", ...)` gave the schema three lines up. The old code did the same through `$I.make("Instant")`; the comment says it is on purpose (one OpenAPI component for both sides). See the report: a rule for the law, or a second name. |

### packages/catalog/domain

| | |
| --- | --- |
| src files | 289, of which 233 changed, and `internal/identity.ts` written (it had none) |
| findings before | 448 (R0 1, R3 446, R4 1), 415 marked mechanical |
| findings after | 42 |
| cleared | 406, **90.6%** |
| left by the fix with a note | 13 (each is one of the "no description" rows below) |
| second run | changes nothing |
| type-check | **clean** after two corrections to the fix, in `fixed/catalog-domain/src/`; `bun run scratch:check` passes |

What the first type-check found: 15 errors, all one diagnostic, `effect(unnecessaryPipeChain)`. The fix had turned
`x.pipe(a).annotate({...})` into `x.pipe(a).pipe($I.annotate(...))` (9) and `x.annotate({...}).pipe(S.toTaggedUnion(...))`
into `x.pipe($I.annotate(...)).pipe(...)` (6). The fix now puts the step into the pipe beside it (last in the pipe before,
first in the pipe after), and the copy is clean. No other error, in either copy.

Every finding it left:

| where | rule | what a person settles |
| --- | --- | --- |
| src/Answer/values/AllowanceAnswer.value.ts:17 | R2 | the name "CatalogAllowanceAnswerKind" is not AllowanceAnswerKind |
| src/Answer/values/AllowanceAnswer.value.ts:28 | R2 | "CatalogAllowanceTaken" is not Taken |
| src/Answer/values/AllowanceAnswer.value.ts:39 | R2 | "CatalogAllowanceUsedUp" is not UsedUp |
| src/Answer/values/AllowanceAnswer.value.ts:46 | R2 | "CatalogAllowanceUncounted" is not Uncounted |
| src/Answer/values/AllowanceAnswer.value.ts:53 | R2 | "CatalogAllowanceAnswer" is not AllowanceAnswer |
| src/Draft/values/ResultCounts.value.ts:52 | R2 | "ResultNotConfirmed" is not NotConfirmed |
| src/Draft/values/ResultCounts.value.ts:58 | R2 | "ResultWriting" is not Writing |
| src/Draft/values/ResultCounts.value.ts:90 | R2 | "ResultWritten" is not Written |
| src/Import/values/OutcomeWord.value.ts:26 | R2 | "OutcomeWord" is not OutcomeWordText (a local helper const) |
| src/Import/values/OutcomeWord.value.ts:64 | R2 | "OutcomeWordFromText" is not OutcomeWord; renaming it collides with the line above |
| src/Review/internal/context.ts:55 | R2 | "FileRow" is not FileRowSchema |
| src/values/SplitPart.value.ts:15 | R2 | the check `Split` is named "SplitPart" |
| src/Confirm/values/Sentence.value.ts:11 | R3 | Sentence: no name and no description |
| src/Draft/values/BatchWritten.value.ts:89 | R3 | BatchPlan: no name and no description |
| src/Draft/values/DraftActivityLine.value.ts:51 | R3 | DraftActivityLine: no name and no description |
| src/Draft/values/DraftWrite.value.ts:138 | R3 | DraftWriteKind: no name and no description |
| src/Draft/values/StoredResult.value.ts:140 | R3 | StoredResult: no name and no description |
| src/Import/values/ConfirmPlanHistory.value.ts:122 | R3 | PlanHistory: no name and no description |
| src/Import/values/ConfirmWrite.value.ts:58 | R3 | ConfirmWriteFields (an `S.Opaque`): no name and no description |
| src/Import/values/ConfirmWrite.value.ts:68 | R3 | ConfirmWriteSource (an `S.Opaque`): no name and no description |
| src/Review/CellReading.rules.ts:160 | R3 | VendorCell (an `S.Opaque`): no name and no description |
| src/values/ActStanding.value.ts:83 | R3 | ActStanding: no name and no description |
| src/values/Below.value.ts:143 | R3 | BelowState: no name and no description |
| src/values/LevelState.value.ts:115 | R3 | LevelState: no name and no description |
| src/values/SplitPart.value.ts:26 | R3 | SplitPart: no name and no description |
| src/Import/Imports.handler.ts:282 | R4 | the tagged error DraftContention has no description (its `$I.id` was written) |
| src/Import/Import.state.ts:327 | R5 | "State", given in Group.state.ts:148 |
| src/Item/Item.state.ts:103 | R5 | "State", given in Group.state.ts:148 |
| src/Row/Row.state.ts:139 | R5 | "State", given in Group.state.ts:148 |
| src/Import/values/Decided.value.ts:68 | R5 | "Decided", given in Group.state.ts:106 |
| src/Row/Row.state.ts:106 | R5 | "Decided", given in Group.state.ts:106 |
| src/Import/values/TakeBackCounts.value.ts:16 | R5 | "TakeBackCounts", given in Draft/values/ImportBatch.value.ts:72 |
| src/Import/values/TakenBack.value.ts:42 | R5 | "TakenBack", given in Import.state.ts:254 |
| src/Import/values/TookBack.value.ts:26 | R5 | "TakenBack", given in Import.state.ts:254 |
| src/Item/Item.state.ts:79 | R5 | "Removed", given in Import.state.ts:289 |
| src/Item/commands/CreateItem.command.ts:34 | R5 | "Outcome", given in Import/commands/AuthorizeConfirmPlanExpiry.command.ts:26 |
| src/Item/commands/RemoveItem.command.ts:35 | R5 | "Outcome", as above |
| src/Item/commands/RestoreItem.command.ts:35 | R5 | "Outcome", as above |
| src/Row/Row.aggregate.ts:61 | R5 | "Row" (the aggregate block), given in Reading/values/Row.value.ts:34 |
| src/Row/Row.state.ts:45 | R5 | "Untouched", given in Group.state.ts:52 |
| src/values/ActStanding.value.ts:67 | R5 | "Undone", given in Row/values/Undone.value.ts:27 |
| src/values/Patch.value.ts:15 | R5 | "Patch", given in Review/values/Patch.value.ts:56 |

(All paths under `packages/catalog/domain/`.) Nothing is left for the fix: no finding the law marks mechanical remains.

## Every owned package (measured, in memory)

| package | src files | files changed | before | law: mechanical | after | cleared | share | no description | R2 name differs | R5 given twice | other | after, law as written |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| apps/inventory | 87 | 22 | 55 | 40 | 14 | 41 | 74.5% | 14 | 0 | 0 | 0 | 14 |
| apps/model | 17 | 7 | 13 | 12 | 1 | 12 | 92.3% | 1 | 0 | 0 | 0 | 1 |
| packages/access/contract | 15 | 14 | 36 | 36 | 0 | 36 | 100% | 0 | 0 | 0 | 0 | 0 |
| packages/access/domain | 25 | 16 | 44 | 43 | 0 | 44 | 100% | 0 | 0 | 0 | 0 | 2 |
| packages/access/host | 16 | 11 | 30 | 28 | 3 | 27 | 90% | 0 | 1 | 2 | 0 | 5 |
| packages/access/web | 42 | 20 | 45 | 43 | 1 | 44 | 97.8% | 1 | 0 | 0 | 0 | 1 |
| packages/catalog/contract | 97 | 89 | 211 | 175 | 19 | 192 | 91% | 14 | 2 | 2 | 1 | 19 |
| packages/catalog/domain | 289 | 233 | 448 | 415 | 42 | 406 | 90.6% | 14 | 12 | 16 | 0 | 42 |
| packages/catalog/host | 37 | 19 | 87 | 63 | 18 | 69 | 79.3% | 14 | 1 | 3 | 0 | 42 |
| packages/catalog/web | 92 | 35 | 112 | 104 | 7 | 105 | 93.8% | 7 | 0 | 0 | 0 | 44 |
| packages/client | 34 | 16 | 31 | 26 | 5 | 26 | 83.9% | 5 | 0 | 0 | 0 | 5 |
| packages/drivers/better-auth | 11 | 7 | 34 | 33 | 0 | 34 | 100% | 0 | 0 | 0 | 0 | 0 |
| packages/drivers/d1 | 5 | 5 | 15 | 13 | 0 | 15 | 100% | 0 | 0 | 0 | 0 | 0 |
| packages/drivers/openrouter | 9 | 7 | 30 | 29 | 0 | 30 | 100% | 0 | 0 | 0 | 0 | 2 |
| packages/foundation/browser/browser | 7 | 1 | 1 | 1 | 0 | 1 | 100% | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/csv | 16 | 11 | 83 | 83 | 0 | 83 | 100% | 0 | 0 | 0 | 0 | 14 |
| packages/foundation/modeling/vocabulary | 5 | 4 | 77 | 77 | 0 | 77 | 100% | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/xlsx | 20 | 14 | 96 | 95 | 2 | 94 | 97.9% | 1 | 1 | 0 | 0 | 7 |
| packages/foundation/primitive/observability | 6 | 3 | 10 | 9 | 1 | 9 | 90% | 1 | 0 | 0 | 0 | 1 |
| packages/foundation/testing/test-throw | 1 | 0 | 0 | 0 | 0 | 0 | – | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/typing/unsafe-assert | 1 | 0 | 0 | 0 | 0 | 0 | – | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/ui-system/form | 13 | 7 | 14 | 14 | 0 | 14 | 100% | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/ui-system/ui | 160 | 15 | 22 | 18 | 5 | 17 | 77.3% | 4 | 0 | 1 | 0 | 5 |
| packages/infra | 13 | 10 | 60 | 60 | 0 | 60 | 100% | 0 | 0 | 0 | 0 | 1 |
| packages/kernel | 17 | 15 | 45 | 45 | 1 | 44 | 97.8% | 0 | 0 | 1 | 0 | 1 |
| packages/ontology | 22 | 13 | 91 | 86 | 4 | 87 | 95.6% | 2 | 0 | 2 | 0 | 11 |
| packages/review | 149 | 83 | 192 | 181 | 7 | 185 | 96.4% | 4 | 3 | 0 | 0 | 7 |
| packages/tooling/tool/cli | 276 | 162 | 613 | 602 | 27 | 586 | 95.6% | 8 | 5 | 14 | 0 | 27 |
| packages/usage/contract | 5 | 4 | 13 | 13 | 0 | 13 | 100% | 0 | 0 | 0 | 0 | 0 |
| packages/usage/domain | 14 | 13 | 20 | 19 | 1 | 19 | 95% | 1 | 0 | 0 | 0 | 1 |
| **all** | 1501 | 856 | 2528 | 2363 | **158** | **2370** | **93.8%** | 91 | 25 | 41 | 1 | 252 |

What the 158 are:

- **91 with no description**: the census's 91, the same places. 69 are exported schemas or `S.Opaque` classes with no
  annotation at all (the fix leaves them with a note: it never writes a description); 22 are tagged errors and classes
  whose `$I.id` the fix did write, and whose record has no description (R4).
- **25 names that differ** from their class or const (R2): the census's 25. The fix keeps the name the code wrote, so a
  person chooses. Renaming each literal to its declaration's name would collide in 2 cases (`OutcomeWordFromText`,
  `DefaultsCarried`); several are deliberate, the literal naming the concept and the const a helper (`ColumnData`,
  `EditTextShape`, `FixGroupData`, `FileRowSchema`, `OutcomeWordText`).
- **41 names given twice** (R5): 35 across files (the census's 28 names: a name given in n places gives n − 1
  findings) and 6 within one file the census did not forecast: two encoded sides named as their schema
  (`S.annotateEncoded($I.named("Instant"))`, `UnitCost`) and four checks written inside a schema's own chain under the
  schema's name (`StagePassword`, `NonBlankSecret`, `HeaderLine`, `NfcText`).
- **1 hand-written identifier** with no description of its own: `S.isLowercased({ identifier: "LowerCaseTag",
  expected, arbitraryConstraint })` in catalog/contract `Item/values/ItemFields.value.ts:37`.

Every fixed file parses, and a second run of the fix changes no file in any package.

## What else was checked, and what was not

- **Type-check**: kernel and catalog/domain only (306 files), clean under `bun run scratch:check` (the repository's
  profile, Effect diagnostics on). The other 28 packages were not type-checked. Not verified.
- **Formatting**: the fix writes at the nodes' offsets and lays nothing out, so a line it lengthens stays long. `oxfmt
  --check` with the repository's `.oxfmtrc.json`, run on copies in a temporary folder, flags 161 of the 307 fixed files of
  the two packages; on the original files it flags 16, a difference of that temporary folder (in place they pass) that
  was not reconciled. So about 145 files of these two need `bun run format` after the fix. A sweep runs the fix, then the
  formatter.
- **Tests** of the fixed packages were not run (they import the package by its name, so they would need the fixed code in
  place). The identifier strings change (`@beep/inventory/kernel/AccessError/Forbidden` becomes
  `@inventory/kernel/Forbidden`); research 04 counts about 40 test lines that read one. Not measured here.
- **Cost**: the fix over all 1,501 files takes about 4.3 s summed in process, the law about 2.6 s, at a load average
  between 27 and 50. Not measured on an idle machine.

## The sweep: what each pull request would carry

Measured for every package: what the fix clears and what a person settles (the table above). Extrapolated, from the two
copies that type-check clean: that the other packages' fixed code type-checks too, and that each needs `bun run format`
on roughly half the files it changes.

| package | files the fix changes | fix clears | a person settles | of which: descriptions / names differ / given twice / other |
| --- | --- | --- | --- | --- |
| packages/tooling/tool/cli | 162 | 586 | 27 | 8 / 5 / 14 / 0 |
| packages/catalog/domain | 233 | 406 | 42 | 14 / 12 / 16 / 0 |
| packages/catalog/contract | 89 | 192 | 19 | 14 / 2 / 2 / 1 |
| packages/review | 83 | 185 | 7 | 4 / 3 / 0 / 0 |
| packages/catalog/web | 35 | 105 | 7 | 7 / 0 / 0 / 0 |
| packages/foundation/modeling/xlsx | 14 | 94 | 2 | 1 / 1 / 0 / 0 |
| packages/ontology | 13 | 87 | 4 | 2 / 0 / 2 / 0 |
| packages/foundation/modeling/csv | 11 | 83 | 0 | |
| packages/foundation/modeling/vocabulary | 4 | 77 | 0 | |
| packages/catalog/host | 19 | 69 | 18 | 14 / 1 / 3 / 0 |
| packages/infra | 10 | 60 | 0 | |
| packages/access/domain | 16 | 44 | 0 | |
| packages/access/web | 20 | 44 | 1 | 1 / 0 / 0 / 0 |
| packages/kernel | 15 | 44 | 1 | 0 / 0 / 1 / 0 |
| apps/inventory | 22 | 41 | 14 | 14 / 0 / 0 / 0 |
| packages/access/contract | 14 | 36 | 0 | |
| packages/drivers/better-auth | 7 | 34 | 0 | |
| packages/drivers/openrouter | 7 | 30 | 0 | |
| packages/access/host | 11 | 27 | 3 | 0 / 1 / 2 / 0 |
| packages/client | 16 | 26 | 5 | 5 / 0 / 0 / 0 |
| packages/usage/domain | 13 | 19 | 1 | 1 / 0 / 0 / 0 |
| packages/foundation/ui-system/ui | 15 | 17 | 5 | 4 / 0 / 1 / 0 |
| packages/drivers/d1 | 5 | 15 | 0 | |
| packages/foundation/ui-system/form | 7 | 14 | 0 | |
| packages/usage/contract | 4 | 13 | 0 | |
| apps/model | 7 | 12 | 1 | 1 / 0 / 0 / 0 |
| packages/foundation/primitive/observability | 3 | 9 | 1 | 1 / 0 / 0 / 0 |
| packages/foundation/browser/browser | 1 | 1 | 0 | |

Eleven packages need no person at all; the fix alone takes them to zero. The CLI and catalog/domain are the two large
pull requests (162 and 233 files); catalog/domain's 16 names given twice are settled before the fix runs, as the law
reports them only once the names are written.
