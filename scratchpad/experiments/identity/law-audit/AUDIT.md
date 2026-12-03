# The identity law's census, audited

A sceptic's pass over `../law/` (the law, `CENSUS.md`) and `../law-fix/` (the autofix, `MEASURE.md`), on 2026-12-03,
branch `identity/exploration` at `56737896` with the working tree as it stood. Nothing in either folder was edited.
What is in this folder: this file and `bypass.test.ts` (29 cases, green: `cd scratchpad && bunx vitest run
experiments/identity/law-audit`). `bun run scratch:check` passes with it.

How the numbers below were got: a throwaway runner outside the repository (written for this audit, independent of
the two lanes' runners) lists the owned workspaces with `git ls-files`, reads every `.ts`/`.tsx`/`.mts`/`.cts` file
under `<workspace>/src/` or `<workspace>/<folder>/src/`, and calls the law's own `censusOf`, `readPackage` and the
fix's `fixPackage`. The two lanes' own runners were also found (uncommitted, in the session's shared scratch folder)
and rerun unchanged.

## 1. False positives: 40 findings opened at their line

**How they were drawn.** Stratified by rule. Within a rule the findings were ordered by the SHA-1 of
`audit-2026-12-03:<file>:<line>:<rule>:<message>` and taken in that order, at most two from one package while other
packages remained. R0 4, R1 8, R3 16 and R4 4 come from the census's findings on today's code. Today's code gives
**no** R2, R4b or R5 finding (those rules read only the new verbs, which nothing uses yet), so R2 4 and R5 4 come from
the law's findings on the fix's output for the whole repository (the "after" of `MEASURE.md`). R4b has no finding in
either and could not be sampled; it is held only by the control cases in `bypass.test.ts`. The sample spans 18
packages.

| # | rule | where | what the line holds | verdict |
| --- | --- | --- | --- | --- |
| 1 | R0 | apps/inventory/src/internal/identity.ts | no such file; the app declares 40 covered things | true |
| 2 | R0 | packages/foundation/ui-system/form/src/internal/identity.ts:11 | `export const $FormId = Id.make("inventory")...` | true |
| 3 | R0 | packages/catalog/host/src/internal/identity.ts | no such file; 76 covered declarations | true |
| 4 | R0 | packages/drivers/better-auth/src/internal/identity.ts:11 | `export const $BetterAuthId = $I.compose(...)` | true |
| 5 | R1 | packages/review/src/Draft/values/ColumnKey.value.ts:9 | `import { $ReviewId } from "../../internal/identity.ts"` | true, redundant (see below) |
| 6 | R1 | packages/drivers/openrouter/src/OpenRouter.service.ts:34 | `import { $OpenrouterId } ...` | true, redundant |
| 7 | R1 | packages/review/src/Draft/values/GroupHeading.value.ts:12 | `import { $ReviewId } ...` | true, redundant |
| 8 | R1 | packages/access/domain/src/Session/values/SignUpEmail.value.ts:10 | `import { $AccessDomainId } ...` | true, redundant |
| 9 | R1 | packages/access/host/src/AuthOptions.config.ts:34 | `import { $AccessHostId } ...` | true, redundant |
| 10 | R1 | packages/foundation/ui-system/form/src/values/ErrorMessage.value.ts:14 | `import { $FormId } ...` | true, redundant |
| 11 | R1 | packages/usage/contract/src/Allowance/values/ModelCallPurpose.value.ts:15 | `import { $UsageContractId } ...` | true, redundant |
| 12 | R1 | packages/kernel/src/SameOrigin.middleware.ts:23 | `import { $KernelId } ...` | true, redundant |
| 13 | R3 | packages/foundation/modeling/csv/src/internal/read.ts:55 | `class Decoded` named by `$I.annoteSchema` | true |
| 14 | R3 | packages/tooling/tool/cli/src/commands/Mutants/PatchMutants.schema.ts:28 | `S.Class(... $I\`PatchMutantEntry\`)` | true |
| 15 | R3 | packages/drivers/better-auth/src/BetterAuthClient.schema.ts:138 | `S.TaggedError(... $I\`BetterAuthClientNotLoaded\`)` | true |
| 16 | R3 | packages/foundation/modeling/csv/src/CsvDiagnostic.schema.ts:385 | `CsvWarning` by `annoteSchema` | true |
| 17 | R3 | packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts:167 | `CarriedWritten` by `annoteSchema` | true |
| 18 | R3 | packages/kernel/src/SessionLookup.port.ts:56 | `SessionVerdict` by `annoteSchema` | true |
| 19 | R3 | packages/catalog/host/src/internal/importKit.ts:220 | local `class SaveWrite extends S.Opaque` with no annotation | true (a person writes the description) |
| 20 | R3 | packages/ontology/src/Reason.service.ts:157 | `JavaVersion` by `annoteSchema` | true |
| 21 | R3 | packages/catalog/domain/src/Draft/values/ImportBatch.value.ts:140 | `export class ImportBatch` with no identifier | true |
| 22 | R3 | packages/catalog/domain/src/values/SpreadsheetTable.value.ts:20 | `export const FileKind = LiteralKit(...).annotate({ description })` | true |
| 23 | R3 | packages/foundation/modeling/xlsx/src/XlsxWorkbook.schema.ts:177 | `XlsxExcelSheetName` by `annoteSchema` | true |
| 24 | R3 | packages/catalog/contract/src/Import/Import.rejection.ts:366 | `S.annotate({ identifier: "ReopenRejection", ... })` | true |
| 25 | R3 | packages/foundation/ui-system/ui/src/values/ChangeState.value.ts:11 | `.annotate({ identifier: "ChangeState", ... })` | true |
| 26 | R3 | packages/catalog/contract/src/Import/values/RowOutcome.value.ts:64 | local `class RowAlready`, `identifier: "RowAlready"` | true |
| 27 | R3 | packages/review/src/Draft/values/Variant.value.ts:19 | `Variant` by `annoteSchema` | true |
| 28 | R3 | packages/review/src/Region/values/ColumnCandidate.value.ts:19 | `ColumnCandidate` by `annoteSchema` | true |
| 29 | R4 | packages/catalog/domain/src/Import/Imports.handler.ts:281 | `S.TaggedError()("DraftContention", {})`, no record | true |
| 30 | R4 | apps/inventory/src/server/Security.rules.ts:92 | `TaggedError()("UnreadablePage", { cause })`, no record | true |
| 31 | R4 | apps/inventory/cli/src/Cli.errors.ts:89 | `TaggedError()("CheckFailed", {})` | true |
| 32 | R4 | packages/catalog/web/src/Upload.atoms.ts:74 | `TaggedError()("ReadFailed", { message })` | true |
| 33 | R2 | packages/catalog/domain/src/Draft/values/ResultCounts.value.ts:58 (fixed) | `class Writing` named "ResultWriting" | true (a person renames) |
| 34 | R2 | packages/tooling/tool/cli/src/commands/Laws/Defaults.check.ts:346 (fixed) | `const BaselineLine` named "DefaultsLine" | true |
| 35 | R2 | packages/catalog/domain/src/Answer/values/AllowanceAnswer.value.ts:39 (fixed) | `class UsedUp` named "CatalogAllowanceUsedUp" | true |
| 36 | R2 | packages/review/src/Row/values/EditText.value.ts:48 (fixed) | `class EditTextShape` named "EditText" | true |
| 37 | R5 | packages/tooling/tool/cli/src/commands/Laws/internal/refCallbacksCode.ts:338 (fixed) | "Verdict", also in eventPropsCode.ts:135 | true |
| 38 | R5 | packages/catalog/domain/src/Item/commands/RestoreItem.command.ts:35 (fixed) | "Outcome", in four command files | true |
| 39 | R5 | packages/tooling/tool/cli/src/commands/VersionSync/VersionSync.task.ts:98 (fixed) | "VersionSpec", also in Specifier.schema.ts | true |
| 40 | R5 | packages/catalog/host/src/ImportBatchStore.adapter.ts:64 (fixed) | local `OwnerRow`, also in DraftStore.adapter.ts | true |

**40 of 40 are true** against the rule as written. The law is not wrong at any line it reports on today's code. What
is wrong is the arithmetic around it:

- **R1's 203 findings are one per file, all `import { $<Pkg>Id } from ".../internal/identity.ts"`.** 195 of the 203
  files also hold R3 findings. They are a symptom of R0 (the identity file exports `$<Pkg>Id`), not 203 places to
  settle; they disappear when R0 is fixed.
- **R4's 22 sit on the same line as an R3 finding** (22 of 22): one declaration, two findings.
- **R3 fires on every covered declaration** (2,219 = 2,113 + 106 blocks) plus 56 hand-written `identifier:` records.
  So "2,528 findings" is 2,219 declarations + 56 records + 203 import lines + 28 identity files + 22 duplicates. The
  places that change are about **2,506**; the declarations, the plan's real unit, are **2,219**.
- The law marks the 56 hand-written identifiers "for a person"; the fix clears them by keeping the name written. The two
  classify the same place differently, so "2,363 mechanical / 165 for a person" understates what the fix does (it
  cleared 2,370).

A false positive the census cannot show, because nothing is on the new composer yet: **a file of `src/internal/` that
imports `./identity.ts` is read as having no composer**, so every declaration in it is "not named" (R3). The law
matches the import by its path ending `internal/identity`, not by resolving it. Over the fixed repository that is **94
false findings in nine packages** (catalog/web 37, catalog/host 24, csv 14, ontology 7, xlsx 5, access/domain 2,
access/host 2, openrouter 2, infra 1; reproduced, and held by a case in `bypass.test.ts`). `MEASURE.md` reports it,
then counts around it. The plan cannot sweep those nine packages until the law resolves the import.

## 2. False negatives: 25 files read by hand

**How they were picked.** `rg -l` over `apps` and `packages` for
`S\.(Class|Opaque|TaggedError|TaggedClass|ErrorClass)<`, `Context\.(Service|Reference)<`, `Domain\.[A-Z]` and the two
middleware `Service<` forms, restricted to the census's 30 workspaces' `src`, sorted: 609 files; every 24th taken
(609 / 25), the first 25. 13 packages. In each I listed every class (at any depth), every top-level const whose
value is a schema, every `export { }`, `export default` and namespace, by a grep of those lines and then the file
around each; the six files over 400 lines were not read line by line beyond that.

| file | R3 by hand (letter) | law | by intent | note |
| --- | --- | --- | --- | --- |
| apps/inventory/cli/src/App.service.ts | 1 | 1 | 1 | |
| apps/model/src/Usage.host.ts | 0 | 0 | 0 | layers only |
| packages/access/host/src/MemberDirectory.adapter.ts | 3 | 3 | 3 | |
| packages/catalog/contract/src/Catalog.contract.ts | 4 | 4 | 4 | three `HttpApiGroup.make("...")` names are outside R3 |
| packages/catalog/contract/src/Import/values/UnusedColumn.value.ts | 1 | 1 | 1 | |
| packages/catalog/contract/src/values/StagedColumn.value.ts | 1 | 1 | 1 | |
| packages/catalog/domain/src/Draft/DraftStore.port.ts | 1 | 1 | 1 | |
| packages/catalog/domain/src/Draft/values/DraftRead.value.ts | 1 | 1 | 1 | |
| packages/catalog/domain/src/Import/events/ActCounted.event.ts | 1 | 1 | 1 | block |
| packages/catalog/domain/src/Import/values/Confirmed.value.ts | 6 | 6 | 6 | |
| packages/catalog/domain/src/Item/commands/RestoreItem.command.ts | 2 | 2 | 2 | |
| packages/catalog/domain/src/Reading/values/CsvFormat.value.ts | 1 | 1 | 1 | local `CsvEncodingName.pick(...)` not seen as a schema |
| packages/catalog/domain/src/Review/values/RowPart.value.ts | 1 | 1 | 1 | |
| packages/catalog/host/src/internal/auditLine.ts | 2 | 2 | 2 | |
| packages/catalog/web/src/internal/view.ts | 6 | 6 | 6 | |
| packages/client/src/SayError.rules.ts | 11 | 11 | 11 | 8 local schemas, correctly not covered |
| packages/foundation/modeling/csv/src/internal/read.ts | 3 | 3 | **4** | `SepLineMatch` is exported through `readSchemas = { ... }` |
| packages/foundation/ui-system/ui/src/components/file-upload.tsx | 1 | 1 | 1 | locals `AnyFile`, `FileState`, `StoreAction` not seen as schemas |
| packages/ontology/src/Generated.data.ts | 4 | 4 | 4 | |
| packages/review/src/Grid/ReviewGrid.runtime.ts | 1 | 1 | 1 | |
| packages/review/src/SavedProgress/values/FileKeeping.value.ts | 1 | 1 | 1 | |
| packages/tooling/tool/cli/src/commands/Deps/DepsLockfile.task.ts | 2 | 2 | 2 | |
| packages/tooling/tool/cli/src/commands/Laws/internal/defaultsCode.ts | 1 | 1 | **2** | `DefaultsKind` is exported through `defaultsFindingFields = { kind: DefaultsKind }` |
| packages/tooling/tool/cli/src/commands/Laws/ShapeRules.check.ts | 0 | 0 | 0 | |
| packages/tooling/tool/cli/src/commands/Release/Release.task.ts | 6 | 6 | 6 | |
| **25 files** | **61** | **61** | **63** | |

**Miss rate: 0 of 61 by the letter of R3; 2 of 63 (3.2%) by its intent** (a schema another file can reach).

The sample is biased toward files with a class (that is how they were picked), so two repository-wide checks followed:

- **Classes**: every line in owned `src` of the form `class X extends S.*|Context.Service|Context.Reference|*Middleware.Service|Model.Class|Domain.*|*.extend`:
  1,396 by grep; 17 not recorded by the law, and all 17 are inside strings or comments. **0 classes missed.**
- **Exported schema consts**: every `export const` the law did not record, filtered for a schema-looking value and read:
  **7 exported schemas the law does not see**, because its shape test (`isSchemaValue`) misses their form:

  | where | form the law does not recognise |
  | --- | --- |
  | packages/catalog/web/src/Reading/values/BrowserFile.value.ts:20 | `S.instanceOf(File, ...)`: a maker starting small, not on `schemaMakers` |
  | packages/review/src/Draft/values/GroupPatches.value.ts:13 | `Patch.pipe(S.Array, S.fromJsonString)`: steps passed as values |
  | packages/review/src/Draft/values/GroupRows.value.ts:13 | the same |
  | packages/foundation/modeling/xlsx/src/internal/numberFormat.ts:25 | `LiteralKit([...]).toTaggedUnion("kind")({...})` with no annotation: a call of a call |
  | packages/catalog/web/src/ImportReview.rules.ts:98 | `StoredChoiceKind.pick([...])` |
  | packages/foundation/ui-system/ui/src/components/data-table/data-table-utils.ts:75 | `FilterOperators.pick([...])` |
  | packages/review/src/Draft/values/FixGroup.value.ts:64 | `FixGroupData.pipe(withStatics(...))` |

  Plus one alias (`export const RowOutcome = ReviewOutcome`, catalog/domain `Review/Review.rules.ts:180`) and at least
  **11 exported objects holding 14 module-local schemas** (`authSettingCodecs`, `organizationSlugCodecs`,
  `storedChange`, `providerCodecs`, `headerSchemas`, `readSchemas`, `EditText`, `dependencyVersion`,
  `defaultsFindingFields`, `patchPreparation`, `twinState`).

  Against the census's 830 exported schemas, about 1% unseen by the letter, about 3% by intent.

## 3. Getting past the law on purpose

Each attempt is a case in `bypass.test.ts` that states what the law reports today. "Passes" means no finding at all.

| attempt | today | the gap |
| --- | --- | --- |
| 1. `const $J = $I`, then `$J.id("X")` | R1 + R3 | none |
| 2. `export { $I } from "./internal/identity.ts"` in B; A imports `$I` from B | R3 on A's class only | the re-export itself passes; the use is refused as "not named", which misleads |
| 3. `const id = $I.id`, then `id("X")` | R3 on the class only | the line `const id = $I.id` passes; R1 does not catch a member read off `$I` |
| 4. a name built by a function, `$I.id(nameOf("X"))` | R1 | none |
| 5. second `Identity.make` in `src/testing/helper.ts`, imported by src | R0 + R3 | none |
| 5b. the helper under `test/`, imported by src as `$I` | R3 | none (src only, and the import is not `internal/identity`) |
| 6. literal key equal to what the composer gives, `"@inventory/probe/X"` | R3 | none |
| 7. a schema exported through an object | **passes** | gap |
| 8. class expression assigned to a const; `S.Class` with no class | R3 + R4 | none |
| 9. `export default class extends S.Class(...)` | R3 + R4 | none |
| 9b. `export default S.String.check(...)` | **passes** | gap |
| 10. `export namespace NS { class X ...; const Y = schema }` | R3 + R4 on X | Y passes (read as module-local) |
| 10b. a namespace const alone | **passes** | gap |
| `S.instanceOf`, `X.pipe(S.Array)`, kit `toTaggedUnion(...)(...)`, `.pick`, `withStatics`, exported | **pass** | gap (forms found in the repository, section 2) |
| an exported object of schemas | **passes** | gap |
| `{ identifier: ID }` (a variable) in a check or a local schema | **passes** | gap: only a literal `identifier` is refused |
| file of `src/internal/` importing `./identity.ts` | R3 | a false finding |

Controls that hold, also in the test: a service named `$I.id("Other")` (R2), a tag unlike its class (R2),
`Identity.make` outside the identity file, picked or under another namespace name (R0), another package's
`internal/identity` by name or by a relative path that leaves the package (R0), a computed class description (R4),
`.annotate($I.named(...))` and a check after the annotation (R4b), the same name through `id` and `named` (R5).

## 4. The fix's measurement, rerun

`MEASURE.md` gives no command: its runner was "a throwaway file in the session's scratch folder". It was found there,
uncommitted, and rerun unchanged against the current tree. **Every number came back the same**: before 2,528 (2,363
mechanical), after 158 with the internal-import adjustment and 252 without, per package as in its table, 6 R5 inside
one file, no file changed by a second run, 307 fixed files of kernel and catalog/domain equal to `law-fix/fixed/`
except the identity import line. The census also reproduced exactly, by the census lane's runner and by this audit's
independent one.

What the rerun does not make true:

- **It is not reproducible from the repository.** Neither runner is committed; a later session cannot rerun either.
- **"After" is judged by the same law.** The fix's 93.8% and "eleven packages need no person" exclude what the law
  cannot see (section 2 and 3), and its 158 is counted *around* a law bug (the 94 internal-import findings).
- **Type-check of the fixed code: 2 of 30 packages.** The other 28 are "extrapolated" in `MEASURE.md`; not verified.
  Tests of the fixed packages were not run; formatting needs `bun run format` on about half the changed files.

## 5. Verdict

**The plan may rely on:**

- **2,113 covered declarations plus 106 blocks (2,219)**, and their split old composer 1,259 / literal 379 / none 475.
  Reproduced twice; 0 classes missed repository-wide; exported schemas undercounted by about 1% (7) by the letter.
- **R0 28, R4 22**, and the 91 declarations with no description (the same 91 places in the census and after the fix).
- **25 names that differ** (R2): the same 25 in both.
- **The fix's per-package "files changed" and "cleared"**, as numbers about what the fix writes; reproduced exactly.

**The plan may not rely on:**

- **"2,528 findings" as work.** 203 are R1 import lines that vanish with R0 and 22 are R4 on R3 places. Plan by the
  2,219 declarations.
- **"28 names given twice".** The law finds 41 R5 (34 names) on the fixed code, 6 of them inside one file (an
  encoded side or an inline check named as its schema) that the census's forecast does not count.
- **"After: 158 / 93.8% cleared / eleven packages need no person"** as the state a sweep reaches. It is bounded by the
  law's own blind spots, assumes the internal-import bug fixed, and is type-checked for 2 of 30 packages.
- **"R4b finds nothing"** beyond today's old-composer chains: no new-composer code exists to try it on.
- **Any of it as rerunnable**, until the runners are commands in the repository.

**The three changes to the law that matter most:**

1. **Resolve the composer's import by path, not by its ending.** `./identity.ts` from `src/internal/x.ts` is the
   package's composer. Today it gives 94 false findings in nine packages once they are converted: a sweep pull request
   for catalog/web, catalog/host, csv, ontology or xlsx would fail its own law.
2. **Cover a schema by being reachable, not by its shape.** Widen `isSchemaValue` to every `S.*` maker (small or
   capital), pipe steps passed as values, calls of calls on a `LiteralKit` static, `.pick`/`.omit`, and `withStatics`;
   or read the exported const's type. And refuse the ways around "exported": a schema in an exported object, in a
   namespace, or as a default export (7 + 14 places today, and the open question below).
3. **Refuse the indirection where it is written.** Any use of `$I` other than `$I.id`, `$I.annotate`, `$I.named` or a
   factory's first argument (a re-export, `const id = $I.id`) is R1 at that line; any `identifier` key in an
   annotation record is refused whatever its value, not only a literal. And report R1's import line once under R0,
   so the census counts places, not symptoms.

## Needs Benjamin

1. **Is a schema exported through an object, a namespace or a default export "exported" for R3?** 14 module-local
   schemas sit in 11 exported objects today (`authSettingCodecs`, `readSchemas`, ...).
   - Yes, refuse the pattern (recommended): a schema another file can reach takes a name, and the law stays
     syntactic. The 14 get a name and a description, or move to their own `export const`.
   - No, the object is the export: they stay unnamed, as module-local consts do.
2. **May one schema's encoded side, or a check written inside its chain, carry the schema's own name?** 6 R5 findings
   on the fixed code (`Instant`, `UnitCost` encoded sides; `StagePassword`, `NonBlankSecret`, `HeaderLine`, `NfcText`
   checks).
   - R5 exempts a name repeated within the same declaration's chain (recommended): `kernel/src/Text.schema.ts` says
     the shared name is on purpose (one OpenAPI component), and nothing else is named twice by it.
   - Each takes a name of its own (`InstantEncoded`, `StagePasswordCheck`): R5 stays without an exception.
