---
type: Research
title: "TestSchema: an inventory of places to use it"
description: "Swept apps/ and packages/ (395 test files, 34 of them vendored and left out) against effect/testing/TestSchema: 29 tests that do by hand what it does (A), 6 codecs with a missing decode, encode, rejection or round-trip test (B), 4 schemas it cannot generate for, or round-trip, as written (C), and 20 look-alikes where it is the wrong tool (D); only its Effect forms are usable here, and the words a person reads are this repository's own, so an exact fail() mostly pins Effect's wording."
from: explorations/effect-test-services
---

# TestSchema: an inventory of places to use it

Read against `main` at `0729900d` in the worktree `effect-test-services`, with `effect` 4.1.7 installed
(`node_modules/effect/src/testing/TestSchema.ts`). Every file:line below was opened and read. The 34 vendored test
files of `packages/foundation/modeling/{identity,schema,utils}/test` and `primitive/types/test` are left out of the
classes: `bun run vendor:check` fails on any edit to them.

## Summary

| Class | Count | What it is |
| --- | --- | --- |
| A | 29 | A test does by hand what TestSchema does; it could be rewritten on it now |
| B | 6 | A codec with no test of its decode, encode, rejection words or round trip |
| C | 4 | A schema TestSchema cannot generate for, or round-trip, as written |
| D | 20 | Looks like a signal; TestSchema is the wrong tool |

What matters most, in four lines:

1. **Only the Effect forms can be used.** `succeed`, `fail` and `verifyRoundTrip` return Promises, and Benjamin's rule
   bans them (`packages/tooling/tool/cli/src/commands/Laws/Promises.check.ts:2`). `promises:check` refuses `await` and
   `async` in every committed file, tests included (`:8-11`), so a Promise form cannot be awaited or chained; one
   returned straight from an `it` callback names no Promise and passes the check (`:34-41`), but it breaks the rule.
   `succeedEffect`, `failEffect` and `verifyRoundTripEffect` inside `it.effect` are allowed,
   and `arbitrary().verifyGeneration()` is synchronous, so a plain `it` can call it.
2. **The highest-harm reading is not a schema.** A file's cells become money, quantities, dates and keys through
   functions: `readDecimal`, `readUnitCost`, `readCount` and `readDate` (`packages/catalog/domain/src/Review/CellReading.rules.ts:58-93`)
   and `skuKey` (`packages/catalog/contract/src/Item/SkuKey.rules.ts:18`). TestSchema cannot reach them. Their laws
   stay `it.prop`.
3. **The best rewrites are small.** About a dozen tests already encode, decode and compare one value by hand, or
   check a refusal with `isFailure` and never look at its words. Each rewrite is a few lines, and most turn one
   example into 100 generated cases.
4. **`succeed` compares with `assert.deepStrictEqual`, not the schema's equivalence**
   (`TestSchema.ts:55-61`). A decoded `BigDecimal` from `"12.50"` has scale 2 and does not equal one written
   `12.5`. An `S.Class` or `Model.Class` value equals only an instance of the same class. `verifyRoundTripEffect`
   uses `Schema.toEquivalence` (`TestSchema.ts:317-336`), so it has neither problem.

## The two facts asked for

**`expect` or `assert`.** Tests here assert with vitest's `expect`: 356 of the 395 test files call it. One test file
calls `assert.` (`packages/foundation/modeling/schema/test/SchemaUtils/optionalDefect.test.ts`, vendored). 116 files
import narrowing helpers from `@effect/vitest/utils` (`assertSome`, `assertSuccess` and the rest), and those already
throw through `node:assert`: `node_modules/@effect/vitest/src/utils.ts:19` imports it. Mixing TestSchema's
`node:assert` failures into these tests follows that precedent and breaks no rule:

- `nodeBuiltinImport` (`tsconfig.base.json:196`) reads our imports, and a test imports
  `effect/testing/TestSchema`, the module-path form `effect-imports:check` wants. The TestClock and TestConsole
  imports already use it, for example `packages/client/test/Connection.atoms.test.ts:19`.
- The `throw` inside TestSchema is the library's own, and `throw:check` reads our code.
- In the Effect forms a mismatch becomes a defect, which fails an `it.effect` test with the assertion's message.

**Whose words a person reads.** This repository's own, never `SchemaIssue.defaultFormatter`. No source file calls
the formatter. The places that write words:

- A cell's reason is written in `packages/catalog/domain/src/Review/internal/faults.ts:135`, for example
  "Unit cost … is not an amount in dollars written as digits."
- An edit's refusal is in `packages/catalog/domain/src/Item/ItemEdit.rules.ts:105`.
- A refused request reads "<Field> was not accepted. Check it and try again." (`packages/client/src/SayError.rules.ts:125`).
  Its header says the screen never shows a provider's own text (`SayError.rules.ts:3`).

So an exact `fail(input, message)` pins Effect's wording (`Expected a string matching the RegExp …`, `Missing key`),
which no person reads. The exceptions are the places where a schema issue carries this repository's own words:

- the `expected` annotations on `Cost` (`packages/catalog/contract/src/Item/values/UnitCost.value.ts:31`), `IsoDate`
  (`IsoDate.value.ts:27`) and `PublicUrl` (`packages/drivers/better-auth/src/BetterAuth.config.ts:41`);
- the sentence about pieces, under `chunkCount` (`packages/catalog/contract/src/Staging/Upload.payload.ts:82`);
- the CSV and XLSX messages wrapped in `InvalidValue` (`packages/foundation/modeling/csv/src/Csv.ts:236`,
  `packages/foundation/modeling/xlsx/src/Xlsx.ts:208`).

The CSV words reach the person, but by another road. The app reads a CSV through `Csv.parseBytesInPiecesResult`,
not through the codec, and quotes `result.failure.message` in the file's problem
(`packages/catalog/web/src/internal/spreadsheet/csv.ts:43-54`).

## Rules and helpers that already overlap

**Existing rules on how a schema is tested.**

- **SF-7** (`docs/standards/schema-first.md:209-226`): every new named schema has the property "generates only valid
  values", written as `it.prop([Arbitrary.schema(X)], ([v]) => expect(S.is(X)(v)).toBe(true))` in a
  `*.property.test.ts`. That is `new TestSchema.Asserts(X).arbitrary().verifyGeneration()`, the same check through
  the same `effect/Arbitrary`, since `it.prop` also compiles schemas with `Arbitrary.schema`
  (`node_modules/@effect/vitest/src/internal/internal.ts:98-99`). Two differences: TestSchema defaults to 20 runs,
  and the tests here mostly ask for 50.
- **Pattern 8** of the schema-first playbook (`docs/standards/schema-first-development-prompt.md:748-802`) is the
  round trip written out by hand: encode, decode, then `S.toEquivalence`. It is `verifyRoundTripEffect` line for
  line. Its carve-out (`:796-798`) says a deliberately lossy normalisation needs an idempotence or canonical-form
  law instead, which agrees with the briefing. It also asks for exact encoded examples where a wire or a store
  matters (`:793-794`), which TestSchema's `encoding().succeedEffect(value, wire)` does.
- **The Tests section of the building guide** (`docs/building.md:121-123`): "Many inputs: one `it.prop` from the
  Schema." TestSchema's generated round trip fits it. It names no module for schemas.

**Helpers of this repository's own.**

| Helper | What it does | Overlap with TestSchema | Goes beyond it |
| --- | --- | --- | --- |
| `generatesOnlyValid`: one shared helper (`packages/drivers/better-auth/test/support/generatesOnlyValid.ts:11-21`, 5 test files, 19 calls) and four local copies of the same name (`OpenRouterSchemas.property.test.ts:36`, `HostSchemas.property.test.ts:14`, `D1Schemas.property.test.ts:21`, `RowSchemas.property.test.ts:28`, 36 calls); 55 calls in 9 files | Registers one `it.prop` per schema: generated values pass `S.is`, 50 runs in the shared one, each file's own `runs` in the copies | Exactly `arbitrary().verifyGeneration({ runs })` | Nothing, except that each schema is its own named vitest test |
| `expectRoundTrip` in `packages/foundation/modeling/utils/test/SchemaParity.test.ts:10-20` (vendored) | Encode, decode, `S.toEquivalence` on `it.prop` values | Exactly `verifyRoundTripEffect` | Nothing. It is vendored, so it stays |
| `fcRuns` (`packages/foundation/modeling/{utils,identity,schema}/test/support/fcRuns.ts`, vendored) | A fixed run count | The `runs` option | Nothing |
| `sameBytes` (`packages/catalog/contract/test/StoredBytes.test.ts:17-20`) | Decode captured stored text, encode it again, compare the bytes | None | The wire direction: decode then encode. TestSchema's round trip runs the other way (encode then decode, `TestSchema.ts:328-331`) and does not check that stored bytes survive |
| `draw` (`packages/catalog/contract/test/ItemFields.arbitrary.test.ts:30-31`) | 100 values with `maxDiscards: 0` | `verifyGeneration` | It proves a generator never throws a draw away. `verifyGeneration` allows discards |
| `packages/foundation/testing/test-throw` | The one `throw`, for a test double | None | Not about schemas |

No shared arbitrary module exists. Generators are local classes in each test, for example `DayParts`
(`ItemFields.arbitrary.test.ts:48`) and `LongText` (`packages/catalog/host/test/ItemRows.property.test.ts:42`).
Each draws a case the schema's own generator would rarely reach, so none duplicates a schema (see D).

## Codec census

Every schema with a real transformation, a declaration, a branded or checked money, date, id or key, or a place at
an HTTP, D1-row, file or storage boundary. "Lossy" means the codec changes what it reads on purpose.

- "wire only" marks a codec whose decoded side holds the normal form, so a round trip of decoded values still holds.
- "yes, round trip wrong" marks one whose decoded type does not hold the normal form, so `verifyRoundTrip` fails by
  design.

Columns D, E, W and R are decode tested, encode tested, rejection words tested and round trip tested. "hand"
means written out by hand, not through TestSchema.

### catalog contract

| Codec | file:line | Lossy on purpose? | D | E | W | R |
| --- | --- | --- | --- | --- | --- | --- |
| `UnitCost` (money) | `packages/catalog/contract/src/Item/values/UnitCost.value.ts:48` | wire only: `"012.50"` → `"12.5"` | yes (`packages/catalog/web/test/ReviewRules.test.ts:140`) | yes | no, `isFailure` only (`ReviewRules.test.ts:146`) | wire direction, one value (`CatalogContract.test.ts:96`); generated, no |
| `RowDecision` | `packages/catalog/contract/src/Import/Decision.payload.ts:204` | wire only: junk fields dropped, a field both accepted and undone reads as accepted | yes (`Decision.property.test.ts:66-117`) | yes | no | hand (`Decision.property.test.ts:127-157`, `CatalogContract.test.ts:104`) |
| `storedFlag` (private field) | `Decision.payload.ts:47` | wire only: `undecided` left out | through `RowDecision` | through `RowDecision` | n/a | through `RowDecision` |
| `ImportResult` (declaration, counts add up) | `packages/catalog/contract/src/Import/Import.read.ts:151` | no | `S.is` (`ImportResult.property.test.ts:21-58`) | yes | no | hand, generated (`ImportResult.property.test.ts:76`) |
| `UploadStart` (declaration) | `packages/catalog/contract/src/Staging/Upload.payload.ts:133` | no | rejection path only (`Staged.property.test.ts:172`) | yes | no, the path only | no |
| `ItemFacets` (declaration, counts) | `packages/catalog/contract/src/Item/ItemQuery.payload.ts:316` | no | `S.is` only (`ItemFacets.property.test.ts:73-302`) | no | no | no |
| `ItemQueryParams` (HTTP query) | `packages/catalog/contract/src/Catalog.contract.ts:263` | yes: digits, JSON text, and a filter's `filterId: undefined` is lost in the JSON, so the generated round trip fails (TS-33) | the search default (`packages/catalog/domain/test/ItemSearch.test.ts:56-60`); through the HttpApi client (`apps/inventory/test/server/ImportsTwin.test.ts:101-112`) | through the HttpApi client (same test) | no | no |
| `StagedHeadJson` (stored) | `packages/catalog/contract/src/Staging/Staged.read.ts:134` | no | yes | yes | no | hand (`packages/catalog/host/test/RowSchemas.property.test.ts:52`); stored bytes (`StoredBytes.test.ts:37`) |
| `Stocking` | `packages/catalog/contract/src/Item/values/Stocking.value.ts:50` | wire only: an active item's day is dropped (excess key) | yes (`StoredBytes.test.ts:61`) | yes | no, `isFailure` (`StoredBytes.test.ts:64`) | no (holds; untested) |
| `IsoDate` (date) | `packages/catalog/contract/src/Item/values/IsoDate.value.ts:26` | no | its pattern, against the calendar (`ItemFields.arbitrary.test.ts:69-113`) | identity | no | trivial |
| `RowId`, `UploadKey`, `ItemId` (keys) | `packages/catalog/contract/src/values/RowId.id.ts:16`, `UploadKey.id.ts:10`, `ItemId.id.ts:11` | no | `RowId`: one decode (`CatalogContract.test.ts:116`); the others generation only (`CatalogContract.test.ts:82`) | identity | no | trivial |
| `TypedNumberText` | `packages/catalog/contract/src/Item/values/TypedNumberText.value.ts:14` | wire only (`S.Trim`) | no | no | no | no |
| `StagingOutcome` | `packages/catalog/contract/src/Staging/FileProblem.read.ts:34` | no | hand, one value (`FileProblem.test.ts:99`) | yes, through HttpApi (`FileProblem.test.ts:77-92`) | no | hand, one value (`FileProblem.test.ts:94-104`) |

### catalog host

| Codec | file:line | Lossy on purpose? | D | E | W | R |
| --- | --- | --- | --- | --- | --- | --- |
| `ItemRow` (D1 item row) | `packages/catalog/host/src/internal/itemRow.ts:19` | no | yes (`packages/catalog/host/test/Rows.test.ts:41`) | no | no | no |
| `ItemInsert` (D1 write, `skuKey`) | `packages/catalog/host/src/internal/importRows.ts:115` | wire only: `skuKey` added on encode, dropped on decode | no | yes (`ItemRows.property.test.ts:80`) | no | no |
| `ItemsPiece` | `importRows.ts:153` | no | read by SQL's `json_each` | yes (`ItemRows.property.test.ts:91`) | n/a | n/a |
| `StoredReason` | `importRows.ts:318` | wire only: a reason a past version stored over `maxReason` is shortened | yes (`OutcomeRows.property.test.ts:329-460`) | identity | n/a | holds for decoded values, untested |
| `OutcomeInsert` / `OutcomeRow` | `importRows.ts:348`, `:465` | two schemas, one per version | yes (`OutcomeRows.property.test.ts:86`) | yes (`:62`) | no | n/a (written by one, read by the other) |
| `Stored` (suggestion row, `""` ↔ None; private) | `packages/catalog/host/src/SuggestionStore.adapter.ts:39` | no | no | no | no | no |
| JSON columns of the import store (private) | `packages/catalog/host/src/ImportStore.adapter.ts:58-71` | no | the same compositions, built in the test (`StoredBytes.test.ts:28-38`) | yes | no | stored bytes |
| `StringList` (private) | `packages/catalog/host/src/ItemStore.adapter.ts:115` | no | no | no | no | no |

### catalog domain and web

| Codec | file:line | Lossy on purpose? | D | E | W | R |
| --- | --- | --- | --- | --- | --- | --- |
| `FlagsText` | `packages/catalog/domain/src/values/FlagsText.value.ts:15` | wire only | yes (`Texts.property.test.ts:136`) | yes | no | hand, inside a scenario |
| `ColumnsText` | `packages/catalog/domain/src/Import/values/FieldColumns.value.ts:177` | no | through the command fields (`Texts.property.test.ts:147`) | yes | no | no |
| `GroupPatches`, `GroupRows` | `packages/catalog/domain/src/Review/ReviewFold.rules.ts:94`, `:105` | no | yes | yes | no | hand, generated (`ReviewFold.property.test.ts:251`) |
| `commandText` | `packages/catalog/domain/src/CommandText.rules.ts:14` | yes: canonical bytes, a leading space dropped | yes (`Texts.property.test.ts:147-170`) | n/a | no, `O.none()` | round trip wrong |
| `Row` (defaults) | `packages/catalog/domain/src/Reading/values/Row.value.ts:13` | no | yes (`BoundaryDefaults.test.ts:10`) | yes | n/a | hand, one value |
| `StoredDecisions` | `packages/catalog/domain/src/Import/values/StoredDecisions.value.ts:16` | no | generation only | no | no | no |
| `DimensionsCell`, `VendorsCell` (a file's JSON cells; private) | `packages/catalog/domain/src/Review/CellReading.rules.ts:144`, `:168` | no | through the review's tests | `withPreferred`'s bytes (`BoundaryDefaults.test.ts:30`) | own words through `readDimensions` | no |
| JSON of the in-memory twin | `packages/catalog/domain/src/internal/memoryState.ts:34-37` | no | no | no | no | no |
| `ReadRequest` (worker message, `File`) | `packages/catalog/web/src/internal/protocol.ts:16` | no | no | no | no | cannot be generated |
| `ReaderWorkbook`, `ReaderProgress` (worker wire) | `packages/catalog/web/src/internal/protocol.ts:45`, `:54` | no | no | no | no | no |
| `FileHeader`, `FileExtension` (private) | `packages/catalog/web/src/internal/spreadsheet/read.ts:90`, `:94` | yes: lower case, round trip wrong | through the reader | n/a | n/a | n/a |

### review

| Codec | file:line | Lossy on purpose? | D | E | W | R |
| --- | --- | --- | --- | --- | --- | --- |
| `ReviewDecisionFromFlags` (a saved draft) | `packages/review/src/ReviewDecision.schema.ts:366` | wire only | yes (`DraftFormat.test.ts:78`) | yes | no | hand, generated (`ReviewDecision.property.test.ts:102`) |
| `SavedProgress` (`ByteSizeFromNumber`, `DateTimeUtcFromMillis`) | `packages/review/src/SavedProgress.schema.ts:139`, fields `:108-109` | no | yes | yes | no | hand, with a filtered generator (`ReviewDecision.property.test.ts:116-134`); stored bytes (`DraftFormat.test.ts:26`) |
| `GroupPatches`, `GroupRows` (the review's own copy) | `packages/review/src/ReviewRegion.schema.ts:863`, `:873` | no | one scenario (`Review.test.ts:569`) | yes | no | inside a scenario |
| `TotalCells` (a declaration by identity) | `packages/review/src/internal/schema/totalCells.ts:31` | n/a | `S.is` (`TotalCells.property.test.ts:57`) | identity (the `forbiddenEncoding` at `totalCells.ts:36` is the generator's link only) | no | meaningless |
| `Word`, `Capital`, `Facet` (private) | `packages/review/src/internal/ReviewText.rules.ts:15-27` | yes, round trip wrong | through their functions | n/a | n/a | n/a |

### kernel and access

| Codec | file:line | Lossy on purpose? | D | E | W | R |
| --- | --- | --- | --- | --- | --- | --- |
| `Instant` (a recorded moment) | `packages/kernel/src/Text.schema.ts:84` | wire only: any parseable date text → ISO | yes | yes | no | hand, generated (`Instant.property.test.ts:50`) |
| `emptyWhenLeftOut` | `packages/kernel/src/Wire.schema.ts:100` | wire only | yes (`Wire.test.ts:24`) | yes | n/a | no |
| `nullAsNone`, `absentAsNone` | `Wire.schema.ts:36`, `:60` | no | through `Person` and `Activity` | yes | no | no |
| `Activity` (`Model.Class`, a D1 row) | `packages/kernel/src/Activity.schema.ts:39` | no | yes (`Kernel.test.ts:126`) | yes | no | no |
| `Method`, `Origin` in `ComparedSource` (private, read by `RequestSource.allows`) | `packages/kernel/src/SameOrigin.middleware.ts:22`, `:26` | yes: case folded, round trip wrong | through `RequestSource.allows` (`Kernel.test.ts`) | n/a | n/a | n/a |
| `EmailToFind` (the lookup key) | `packages/access/contract/src/People/values/EmailToFind.value.ts:27` | yes: trimmed and lower-cased into `AccountEmail`, which is not lower-case checked, so the round trip is wrong | yes (`AccessContract.test.ts:79`) | n/a | no, `Exit.isFailure` | wrong tool |
| `SignUpEmail`, `SignUpSetting` | `packages/access/domain/src/Session/values/SignUpEmail.value.ts:14`, `SignUpSetting.value.ts:29` | yes | yes, with the rule (`SignUp.test.ts:14-50`) | n/a | n/a | wrong tool |
| `Person`, `SessionState` | `packages/access/contract/src/People/Person.read.ts:27`, `Session/SessionState.read.ts:121` | no | yes (`AccessContract.test.ts:70`) | yes (`:59`, `:72`) | no | `Person`: wire direction, one value (`AccessContract.test.ts:67-75`); `SessionState`: no |
| `SeedAccount` (private; the twin's seed) | `packages/access/domain/src/Access.memory.ts:35` | yes: an email key worked out through `EmailToFind` | no | no | no | no |

### drivers, infra, foundation, ontology, tooling, client

| Codec | file:line | Lossy on purpose? | D | E | W | R |
| --- | --- | --- | --- | --- | --- | --- |
| `D1Instant` | `packages/drivers/d1/src/D1Instant.schema.ts:34` | wire only | yes (`D1Instant.property.test.ts:21`) | yes | no, `isSchemaError` (`:34-35`) | hand, generated (`:50`) |
| `AuthDriverOptions` | `packages/drivers/better-auth/src/BetterAuth.schema.ts:342` | wire only: slashes fixed into an `AuthBasePath` that forbids them | yes | yes | path only, `toContain` (`BetterAuth.test.ts:53`) | hand (`BetterAuth.schema.property.test.ts:23`) |
| `ClientAnswer` (Better Auth's answer) | `packages/drivers/better-auth/src/BetterAuthClient.schema.ts:100` | wire only: a message left out or undefined reads as None | yes (`BetterAuthClient.test.ts:105-115`) | yes | n/a | no |
| `PublicUrl` | `packages/drivers/better-auth/src/BetterAuth.config.ts:36` | no | yes (`BetterAuth.config.property.test.ts:19`) | identity | no, `isFailure` (`:32`) | trivial |
| `ProviderCostUsd` (money: dollars → millionths) | `packages/drivers/openrouter/src/internal/plan.ts:39` | yes: `Math.round(dollars * 1_000_000)`; encode forbidden | yes, end to end through `OpenRouterTest` (`packages/drivers/openrouter/test/OpenRouter.test.ts:585-602`, rounding, both bounds and a refusal) | forbidden | no | impossible |
| `ReportedTokenCount` / `ReportedTokenTotals` | `packages/drivers/openrouter/src/OpenRouter.schema.ts:391`, `:412` | wire only: null or absent → 0 | yes (`OpenRouterSchemas.property.test.ts:70-96`) | yes | no, `assertNone` | hand, five values decoded then encoded (`OpenRouterSchemas.property.test.ts:70-90`); generated, no |
| `NonBlankSecret` | `packages/infra/src/internal/Secret.ts:13` | no | yes (`Secret.property.test.ts:15`) | identity | no, `S.is` | trivial |
| `CollectorAddress`, `AccessEmails` | `packages/infra/src/Stage.schema.ts:556`, `:611` | yes, round trip wrong | through `StagePlan.rules.ts` (`StagePlan.test.ts`) | no | no | wrong tool |
| `Csv.fromString` / `CsvFromString` | `packages/foundation/modeling/csv/src/Csv.ts:602`, `:615` | no | yes | yes | no; encode refusals checked with `isSchemaError` only (`Csv.behavior.test.ts:652-662`) | hand, one value (`Csv.property.test.ts:64`) |
| `Csv.fromBytes` | `Csv.ts:618` | encoded as UTF-8 | yes (`Csv.behavior.test.ts:147`) | yes (`:658`, `:695`) | yes, exact (`:149-153`) | no |
| `Csv.recordsFromString` | `Csv.ts:638` | yes: missing cells read as `""` | yes (`Csv.behavior.test.ts:551-558`) | yes, exact (`:562-572`) | yes, exact (`:528-537`) | wrong tool |
| `Xlsx.fromBytes` / `XlsxFromBytes` | `packages/foundation/modeling/xlsx/src/Xlsx.ts:439`, `:460` | yes: reads back the canonical workbook | yes | yes | yes, `toContain` (`Xlsx.property.test.ts:335-339`) | hand, against `canonical` (`Xlsx.property.test.ts:218`) |
| `Xlsx.recordsFromBytes` | `Xlsx.ts:466` | no | yes | yes | no | one value, in a span test (`Xlsx.property.test.ts:245`) |
| `XmlNumber`, `XmlBoolean`, `workbookPropertiesFromXml` (private) | `packages/foundation/modeling/xlsx/src/internal/sheet.ts:112`, `:117`; `internal/workbookPart.ts:81` | yes | through the reader (`Xlsx.read.test.ts:147-160`) | through the writer | n/a | n/a |
| `XlsxSheetNameKey`, `ColumnLetters` | `packages/foundation/modeling/xlsx/src/XlsxWorkbook.schema.ts:133`, `XlsxAddress.schema.ts:97` | yes: case folded, round trip wrong | `XlsxSheetNameKey`: yes (`Xlsx.property.test.ts:505-506`); `ColumnLetters`: generation only | n/a | no | wrong tool |
| `TextNode.language` | `packages/ontology/src/Graph.schema.ts:79` | wire only (the decoded side is lower-case checked) | yes (`Generated.test.ts:422-430`) | no | no, `isNone` | no |
| `Title`, `FooterJson`, and about 30 `S.fromJsonString(X)` readers of settings, ledgers, hook input and command output | `packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts:88`, `Pr/Provenance.rules.ts:35`, and others | `Title` yes (sanitised) | `Title` yes (`PrProvenance.test.ts:70`) | the footer through its functions | no | through functions (`PrProvenance.property.test.ts:76`) |
| `FieldWords`, `ProblemSentence` (private; the refused-field sentence) | `packages/client/src/SayError.rules.ts:117`, `:121` | yes, round trip wrong | through `sayError` (`SayError.test.ts:91-94`) | n/a | n/a | wrong tool |

## Class A: rewrite on TestSchema now

In each row, `A` is `new TestSchema.Asserts(X)`. Every call is an Effect form, so each test must be an `it.effect`.

| id | file:line | What it is | The TestSchema version | Size | Risk or catch |
| --- | --- | --- | --- | --- | --- |
| TS-1 | `packages/catalog/web/test/ReviewRules.test.ts:137-152`, `packages/catalog/contract/test/CatalogContract.test.ts:96-102` | Money: `UnitCost` decoded then encoded for 4 texts, refused for 6 with booleans only | One `decoding().succeedEffect(text, BigDecimal.fromStringUnsafe(text))` and one `encoding().succeedEffect(cost, digits)` per case. One `failEffect(text, words)` per refused text, so a failure names the text. `verifyRoundTripEffect()` generates costs from `Cost`'s own `toCodecArbitrary` | S | `deepStrictEqual`: the expected value must be the `BigDecimal` of the same digits (`"12.50"` keeps scale 2). The refusal words are Effect's pattern wording, which the person never reads (faults.ts words the reason) |
| TS-2 | `packages/catalog/contract/test/ImportResult.property.test.ts:76-86` | `ImportResult` encoded, decoded and compared by hand on generated results | `A.verifyRoundTripEffect({ runs: 200 })` | S | `CountedResult` has no `toEquivalence`, so the comparison falls back to `Equal.equals` (`internal/schema/toEquivalence.ts:159-161`). Effect's `Equal` is structural for plain objects, so it should pass; confirm on the first run |
| TS-3 | `packages/catalog/domain/test/BoundaryDefaults.test.ts:10-28` | `Row`: decoding default, `make` default, encode leaves both keys out, one-value round trip | `decoding().succeedEffect(wire, {...wire, extra: [], hidden: false})`, `make().succeedEffect(wire, row)`, `encoding().succeedEffect(row, wire)`, `verifyRoundTripEffect()`. Keep the `structuredClone` line | S | The textbook case: all four TestSchema directions in one test |
| TS-4 | `packages/catalog/contract/test/CatalogContract.test.ts:104-112` | `RowDecision`: one value encoded and decoded back | `encoding().succeedEffect(decided, { accepted: ["unitCost"], out: true })` plus `verifyRoundTripEffect()` | S | The decision is the person's work; the generated round trip covers every place, accept and undo |
| TS-5 | `packages/catalog/contract/test/StoredBytes.test.ts:61-65` | `Stocking`: an active item's day dropped; a discontinued item with no day refused, words unchecked | `decoding().succeedEffect({kind:"active",on:…}, active)`, `encoding().succeedEffect(active, {kind:"active"})`, `decoding().failEffect({kind:"discontinued"}, …)` | S | Lossy on the wire; the round trip of decoded values still holds and can be added. The words are Effect's (`Missing key` at `["on"]`) |
| TS-6 | `packages/access/contract/test/AccessContract.test.ts:77-83` | `EmailToFind` (a lookup key): one decode, two refusals checked with `Exit.isFailure` | `decoding().succeedEffect("  Sam.Okafor@Example.TEST ", "sam.okafor@example.test")`, then `failEffect("   ", …)` and `failEffect("sam", …)` | S | Lossy on purpose: no round trip. The words are Effect's |
| TS-7 | `packages/catalog/contract/test/Staged.property.test.ts:172-183` | `UploadStart` refused on `chunkCount`; only the issue's path is checked | `decoding().failEffect(start, "<n> pieces cannot carry <m> rows: …\n  at [\"chunkCount\"]")` on fixed inputs, plus `verifyRoundTripEffect()`, which no test runs today | S | These are this repository's own words (`Upload.payload.ts:82`), in the 400 the browser gets |
| TS-8 | `packages/catalog/host/test/RowSchemas.property.test.ts:52-61` | `StagedHeadJson` round trip by hand | `verifyRoundTripEffect()` | S | None |
| TS-9 | `packages/drivers/d1/test/D1Instant.property.test.ts:21-37`, `:50-59` | Endpoints decoded and encoded; refusals checked with `isSchemaError`; round trip by hand | `decoding().succeedEffect` and `encoding().succeedEffect` at both endpoints; `decoding().failEffect` and `encoding().failEffect` with words outside them; `verifyRoundTripEffect({ runs: 500 })` | S | The encode-side refusal words are new coverage |
| TS-10 | `packages/kernel/test/Instant.property.test.ts:50-60` | `Instant` round trip by hand, compared by epoch millis | `verifyRoundTripEffect({ runs: 500 })`. `DateTimeUtc` has no equivalence annotation, so the comparison falls to `Equal.equals` (`internal/schema/toEquivalence.ts:196-197`), and a `DateTime.Utc` is equal by epoch millis (`internal/dateTime.ts:44-45`), what the test compares by hand | S | None |
| TS-11 | `packages/kernel/test/Wire.test.ts:24-42` | `emptyWhenLeftOut`: decode `{}`, encode empties as nothing, `make({})` | `decoding().succeedEffect({}, …)`, `encoding().succeedEffect(…, {})`, `make().succeedEffect({}, …)`, and a generated `verifyRoundTripEffect()` | S | None; the combinator every stored draft key uses gets a generated round trip |
| TS-12 | `packages/review/test/ReviewDecision.property.test.ts:102-115` | `ReviewDecisionFromFlags` round trip, compared on the re-encoded flags | `verifyRoundTripEffect()`; keep the `S.is(S.toEncoded(DecisionFlags))` line | S | TestSchema compares decoded values, the test compares wire values; both hold here |
| TS-13 | `packages/catalog/domain/test/ReviewFold.property.test.ts:251-259` | `GroupPatches` and `GroupRows` round trip by hand, zipped | Two `verifyRoundTripEffect()` calls. The review's copies (`ReviewRegion.schema.ts:863`, `:873`) get the same two | S | None |
| TS-14 | `packages/kernel/test/Kernel.test.ts:126-140` | `Activity` (a D1 row): NULL agent ↔ None, decoded then compared | `decoding().succeedEffect({...row, agent: null}, expected)` and `encoding().succeedEffect(stored, {...row, agent: null})` | S | `Activity` is a `Model.Class`, so the expected value must be built with `Activity.make`, or `deepStrictEqual` fails on the prototype |
| TS-15 | `packages/access/contract/test/AccessContract.test.ts:52-75` | `SessionState` and `Person` encoded and compared; `Person` decoded then compared | `encoding().succeedEffect(state, wire)` and `decoding().succeedEffect(wire, person)` | S | None |
| TS-16 | `packages/catalog/contract/test/FileProblem.test.ts:94-104` | One file problem through `S.toCodecJson(StagingOutcome(Staged))`, by hand | `new TestSchema.Asserts(S.toCodecJson(StagingOutcome(Staged))).verifyRoundTripEffect()`; keep the title check | S | None |
| TS-17 | `packages/review/test/DraftFormat.test.ts:76-90` | A kept-then-left-out row decoded and encoded; an empty decision encoded as `{}` | `decoding().succeedEffect({out:true,kept:true}, decision)`, `encoding().succeedEffect(ReviewDecision.make({}), {})`; the `putBack` line stays | S | None |
| TS-18 | `packages/catalog/domain/test/ItemSearch.test.ts:50-60` | A search of 201 characters refused, checked with `toContain("200")`; the search default decoded | `new TestSchema.Asserts(ItemQuery).decoding().failEffect({ ...asked, search: longest + "x" }, <exact words>)` and `new TestSchema.Asserts(ItemQueryParams).decoding().succeedEffect(params, …)` | S | The words are Effect's length message |
| TS-19 | `packages/catalog/contract/test/DecisionBounds.test.ts:53-56` | 50,001 rows refused, checked as a boolean | `decoding().failEffect(…, <words>)` | S | Effect's wording; little gain |
| TS-20 | `packages/foundation/modeling/csv/test/Csv.property.test.ts:64-77` | `CsvFromString` round trip of one table | `new TestSchema.Asserts(Csv.fromString(CsvCodecOptions.make({ read: <a fixed delimiter> }))).verifyRoundTripEffect()` on generated `CsvTable`s, proving the Schema wiring as `:41-60` proves the functions | S | On `CsvFromString` itself the generated round trip fails by design, because the default read detects the delimiter: `{records:[[";","\n"]]}` is written with commas and read back with `;` (seed 1). Only a codec with a fixed delimiter round-trips, as `:41-60` reads with one |
| TS-21 | `packages/foundation/modeling/csv/test/Csv.behavior.test.ts:144-155`, `:519-532` | CSV refusals compared on `error.message`, already exact | `decoding().failEffect(text, "CSV parse failed: heading 2 is empty")` | S | Fewer lines only. These words are this repository's own |
| TS-22 | `packages/drivers/better-auth/test/BetterAuth.test.ts:49-58`, `BetterAuth.schema.property.test.ts:23-36` | `make({})` default compared; path checked with `toContain`; `make` refusals with `toThrow()`; round trip by hand | `make().succeedEffect({}, …)`, `decoding().failEffect({basePath:42}, …)`, `make().failEffect({basePath:"relative"}, …)`, `verifyRoundTripEffect()`; the prefix check stays | M | Two files. Effect's wording |
| TS-23 | `packages/drivers/better-auth/test/BetterAuth.config.property.test.ts:16-33` | `PublicUrl`: accepted origins decoded; six refusals checked with `isFailure` | `succeedEffect(url)` and `failEffect(new URL(address), "Expected an http or https origin, such as https://app.example.com")` | S | The `expected` words are this repository's own, and the message is that sentence alone, with no value after it (checked on `ftp://app.example`) |
| TS-24 | `packages/infra/test/Secret.property.test.ts:9-24` | Blank secrets refused with `S.is`; a kept secret decoded; generation | `failEffect` for each blank, `succeedEffect(text)`, `arbitrary().verifyGeneration()` | S | None |
| TS-25 | `packages/drivers/openrouter/test/OpenRouterSchemas.property.test.ts:70-96`, `:157-180` | Token totals decoded and encoded by hand, refused with `assertNone`; discriminators filled by `make`; blank keys refused with `toThrow()` | `decoding()` and `encoding().succeedEffect` per case; `make().succeedEffect(on, …)`; `failEffect` and `make().failEffect` with words | S | Effect's wording |
| TS-26 | `packages/usage/domain/test/Id.test.ts:15-35` | Empty ids refused through `make` with `toThrow()` and through `S.is` (`:15-25`); a 65-character id refused through `S.is(Actor)` only (`:32-35`) | `make().failEffect` and `decoding().failEffect` with words | S | `TakeCall.Command` and `CallTaken.Event` are `@alchemy.run/domain` blocks; `make()` needs them to be schemas `SchemaParser.makeEffect` accepts. Unverified |
| TS-27 | `packages/ontology/test/Generated.test.ts:421-430` | `TextNode`'s language decoded then compared; refusal checked with `isNone` | `decoding().succeedEffect` and `failEffect`; plus `verifyRoundTripEffect()`, which holds because the decoded tag is lower-case checked | S | None |
| TS-28 | `packages/drivers/d1/test/D1Schemas.property.test.ts:63-73` | Round trip of a test fixture's `JsonBatchRequest` by hand | `verifyRoundTripEffect()`; the `expectTypeOf` line stays | S | Low value: the schema is a fixture |
| TS-29 | 30 files with "generates only valid values", 55 `generatesOnlyValid` calls (for example `packages/catalog/contract/test/CatalogContract.test.ts:82-93`, `packages/access/contract/test/AccessContract.test.ts:39-50`, `packages/catalog/host/test/RowSchemas.property.test.ts:38-48`) | SF-7's property, written as `it.prop` plus `S.is` | `new TestSchema.Asserts(X).arbitrary().verifyGeneration({ runs: 50 })` inside one `it` per schema | L | No gain in what is checked: the same `effect/Arbitrary` run. Its only gains are uniformity and dropping the five `generatesOnlyValid` functions (the shared one in `packages/drivers/better-auth/test/support/` and four local copies). SF-7's own example names `it.prop`, so a sweep waits on Benjamin (question 1) |

## Class B: codecs with a missing test

Ranked by harm to the person importing a file.

| id | file:line | What it is | The TestSchema version | Size | Risk or catch |
| --- | --- | --- | --- | --- | --- |
| TS-30 | `packages/catalog/host/src/internal/itemRow.ts:19` | `ItemRow`, the D1 row every stored item is read from: cost digits, the switches as bits, tags, dimensions and vendors as JSON text. Decoded three times in one scenario (`Rows.test.ts:41`, `:53`, `:55`); never encoded, refused or round-tripped | `verifyRoundTripEffect()`, and `decoding().failEffect` on a row with `isActive: 2` and on a row whose `tags` is not JSON | S | Generation must reach `UnitCost` and `Instant`. Both have arbitraries already |
| TS-31 | `packages/catalog/host/src/internal/importRows.ts:115` | `ItemInsert`: what a confirm writes. Encode is tested; decode and the round trip are not | `verifyRoundTripEffect()` proves the `skuKey` added on encode is dropped on decode and the item comes back whole | S | Keys: the unique index compares this `skuKey` |
| TS-32 | `packages/catalog/contract/src/Item/ItemQuery.payload.ts:316` | `ItemFacets`, the counts beside each filter on Items. Refusals are tested through `S.is` only | `verifyRoundTripEffect()` and one `decoding().succeedEffect` on a wire value | S | None |
| TS-33 | `packages/catalog/contract/src/Catalog.contract.ts:263` | `ItemQueryParams`, the Items address: page and per-page as digits, sort and filters as JSON | `decoding().succeedEffect({page:"2",perPage:"20",sort:"[]",filters:"[]",joinOperator:"and"}, …)`, `failEffect({…page:"0"}, …)`; no generated round trip as written | S | `verifyRoundTripEffect()` fails: a filter's `filterId` is `S.optional` (`ItemQuery.payload.ts:81`), so a generated `filterId: undefined` is lost in the JSON text. It needs `S.optionalKey` there first, or the round trip is left out |
| TS-34 | `packages/drivers/openrouter/src/internal/plan.ts:39` | `ProviderCostUsd`: the provider's dollars as millionths, through `Math.round(dollars * 1_000_000)`. Its decode is tested end to end, rounding included (`OpenRouter.test.ts:585-602`); only an exact half-millionth tie is untested | One `decoding().succeedEffect(0.0000005, 1)` on `providerCodecs.costUsd` pins `Math.round` there | S | Money from a float: the number the day's model spend is counted in. Not the import's money. Lossy by design and `forbiddenEncoding`, so no round trip |
| TS-35 | `packages/catalog/contract/src/values/RowId.id.ts:16`, `UploadKey.id.ts:10`, `ItemId.id.ts:11` | Keys with checks and brands; no refusal is tested | `decoding().failEffect("row-0", …)` and `failEffect` on an empty and a 65-character upload key | S | Effect's wording |
## Class C: cannot be generated, or round-tripped, as written

| id | file:line | What it is | What it needs first | Size | Risk or catch |
| --- | --- | --- | --- | --- | --- |
| TS-37 | `packages/review/src/SavedProgress.schema.ts:139` (`size` at `:108`) | A saved draft, through `S.fromJsonString`. It generates, but its generated values cannot all be encoded: the decoded `ByteSize` admits sizes past `Number.MAX_SAFE_INTEGER`, which `ByteSizeFromNumber` refuses to encode, so `verifyRoundTripEffect()` fails as written and the test filters its generator by hand (`ReviewDecision.property.test.ts:116-121`) | A check on `size` that keeps it to a safe integer, which steers generation, or a `toCodecArbitrary` on the field. Then `verifyRoundTripEffect()` replaces the filter | S | A schema change to a stored shape: the stored bytes stay the same, but whether it is wanted is a decision on the schema |
| TS-38 | `packages/catalog/domain/src/Import/ImportStore.port.ts:143-147` | `ConfirmWrite`: a strict filter, one id per ready row of the plan. Random plans and ids almost never agree, so `Confirm.test.ts:38-71` builds the value by hand from its fields | A `toCodecArbitrary` that draws the plan, then exactly as many ids as it has ready rows | M | None; it is a test-only annotation |
| TS-39 | `packages/catalog/contract/src/Import/Decision.payload.ts:451` (`SaveRequest`; `over` at `:421`) | A save carries `over`: up to 50 decisions per waiting row, each drawn under `RowDecision`'s own checks (no field both accepted and undone, each field once), so many draws are thrown away and the default run sometimes gives up (seed 3: exhausted after 98 runs). `DecisionDelta` and `ConfirmRequest` generate and round-trip at the defaults. The "no row both set and cleared" filter costs almost nothing | Pass `{ maxDiscards: 20_000 }` to `verifyRoundTripEffect`, as `Decision.property.test.ts:36` does, or give `RowDecision` a `toCodecArbitrary` that draws `reverted` from fields not in `accepted` | S | None |
| TS-40 | `packages/catalog/web/src/internal/protocol.ts:16` | `ReadRequest`, the message to the reader worker: encoded by the page (`Upload.atoms.ts:192`), cloned, decoded by the worker (`reader.worker.ts:101`). It holds `S.instanceOf(File)` with no `toCodecArbitrary` ("Unable to derive an arbitrary for an unsupported Declaration") | A `toCodecArbitrary` that builds a `File` from bytes and a name | S | Only `sheet` is transformed (Option ↔ null); the `File` passes through as it is |

## Not opportunities (class D)

- `SchemaParity.test.ts:10-20` and the other vendored tests: vendored; an edit fails `vendor:check`.
- `StoredBytes.test.ts:17-38` (`sameBytes`) and `DraftFormat.test.ts:26-34`: decode-then-encode bytes; TestSchema lacks it.
- `Xlsx.property.test.ts:218-232` (`XlsxFromBytes`): canonicalises; compared against `canonical`.
- `Texts.property.test.ts:147-170` (`commandText`): canonical bytes on purpose; round trip wrong.
- `Texts.property.test.ts:169`, `S.decodeOption(field)("{")`: JSON parse words come from the engine.
- `Decision.property.test.ts:96-104` and `:211-235`, `ItemFacets.property.test.ts:73-302`, `ImportResult.property.test.ts:21-58`: refusal laws over generated mutations; words vary.
- `Instant.property.test.ts:40-48`: generated out-of-range moments; same reason.
- `Staged.property.test.ts:31-90`: independent oracle (Excel's limits) checking the bounds.
- `Staged.property.test.ts:110-121`: a stored head past the upload bound; scenario-specific.
- `SavedProgress.test.ts:249`, `Review.test.ts:569` and `:912`, `ReviewFold.property.test.ts:240-249`, `Texts.property.test.ts:113-139`: a decode that is a step of a scenario.
- `OutcomeRows.property.test.ts:86-100`: written by one schema, read by another (versions).
- `PrProvenance.property.test.ts:76-88`, `PrProvenance.test.ts:255-265`: round trip through render, splice and find functions.
- `Csv.property.test.ts:41-60`, `Xlsx.property.test.ts:49-95`: a law about functions; that is `it.prop`.
- `ItemFields.arbitrary.test.ts:30-131`: discard-free draws; more than `verifyGeneration`.
- `ItemRows.property.test.ts:80-160`: byte-size laws of D1 pieces.
- `reviewParity.test.ts`, `xlsxParity.test.ts`, `csvDifferential.test.ts`: differential tests against another implementation.
- `CellReading.rules.ts:58-140`, `SkuKey.rules.ts:18`: functions, not schemas; use `it.prop`.
- `totalCells.ts:31` (`TotalCells`): identity declaration; nothing to round trip.
- `CollectorAddress`, `AccessEmails` (`Stage.schema.ts:556`, `:611`): decode, refusals and their words are tested through `StagePlan.rules.ts` (`StagePlan.test.ts:76-84`, `:143-154`, `:171-200`); no round trip by design.
- `EmailToFind`, `AccessEmails`, `CollectorAddress`, `Method`/`Origin`, `XlsxSheetNameKey`, `ColumnLetters`, `Word`/`Capital`, `Csv.recordsFromString`: normalise into unchecked types; use `decoding()` and `encoding()` only.

## Open questions for Benjamin

**1. Does the schema-first standard name TestSchema as the way a schema is tested?** SF-7
(`docs/standards/schema-first.md:209-226`) and Pattern 8 (`docs/standards/schema-first-development-prompt.md:748-802`)
spell out by hand what `verifyGeneration` and `verifyRoundTripEffect` do. TestSchema is marked unstable upstream.

- **Name TestSchema for new codec tests, and accept both forms for SF-7 (Recommended).** New codecs get
  `verifyRoundTripEffect` or explicit `decoding`/`encoding` cases. The 30 existing generation files stay as they are
  until each is touched for another reason. This adds no churn and gives new codecs the round trip the census shows
  most lack.
- **Name it, and move all 30 generation files and the five `generatesOnlyValid` functions now (TS-29).** One way everywhere,
  at the cost of a large change that checks nothing new.
- **Leave the standards as they are.** TestSchema is used only where a test is rewritten anyway (the A rows). Nothing
  ties the repository to an unstable module.

**2. Exact refusal words: when are they asserted?** `failEffect` compares the whole message. The person never reads
Effect's messages here, because the screens and `sayError` say this repository's own sentences.

- **Exact words only where the words are this repository's own (Recommended).** These are `expected` annotations,
  the pieces sentence, and the CSV and XLSX messages (TS-7, TS-21, TS-23). Elsewhere a refusal stays a plain failure
  check, named per input. An Effect upgrade that rewords an issue then fails no test that protects nothing the
  person reads.
- **Exact words everywhere a refusal is tested.** This catches any change in a 400 body and costs edits on each Effect
  upgrade that rewords an issue.
- **Never exact words.** Use TestSchema for success cases and round trips only.
