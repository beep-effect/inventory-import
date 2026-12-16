---
type: Research
title: Reducer review sites
description: Baseline seed and write locations assigned to the Reducer module reviewer.
---

# Reducer review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/src/web/Runtime/Models.runtime.ts` |  | 60 Headers set |
| `apps/inventory/test/server/ImportsTwin.test.ts` |  | 374 Context add; 400 HashMap set |
| `packages/access/host/src/ReaderPreferences.adapter.ts` |  | 93 db           .update(user) set |
| `packages/catalog/domain/src/Review/ReviewFold.rules.ts` |  | 374 MutableHashMap set |
| `packages/catalog/domain/test/TakeBackItems.test.ts` |  | 403 A append; 475 Ref set |
| `packages/catalog/web/test/Assistant/Conversation.test.ts` | 65 kept → 72 =, 98 = |  |
| `packages/catalog/web/test/Review/ReviewModelFoldChanged.fold.test.ts` | 31 changedRuns → 40 += |  |
| `packages/catalog/web/test/Review/ReviewModelFoldOnePerson.fold.test.ts` | 20 runs → 31 += |  |
| `packages/catalog/web/test/Review/ReviewModelFoldTwoPeople.fold.test.ts` | 31 twoRuns → 40 += |  |
| `packages/catalog/web/test/support/reviewModelFold.ts` | 569 pressed → 1189 push; 570 pressing → 572 push, 1190 =; 575 changes → 841 +=, 978 +=, 1042 +=, 1122 +=; 576 lastGroup → 1075 =, 1141 =; 577 topGroup → 1074 =, 1140 =; 581 groups → 1067 =, 1139 =; 582 touchedRows → 830 =, 1000 =, 1191 =; 583 touchedGroups → 1076 =, 1142 =, 1192 =; 584 readRows → 1172 =; 585 readGroups → 1179 =; 588 behindRowActs → 1119 +=; 589 sealedUndos → 979 +=; 592 rowGroupedAfter → 973 +=; 593 noChange → 835 +=; 594 noChangeCovered → 836 +=; 597 behindAnswers → 665 =; 611 behindCoveredOtherwise → 818 +=; 612 behindGroupUndos → 1114 +=; 623 history → 633 push; 625 odd → 821 push; 626 readings → 1186 push; 1382 decisions → 1459 =, 1584 =, 1617 =, 1653 =; 1385 tick → 1442 +=, 1467 +=; 1386 presses → 1553 +=; 1387 expected → 1666 push; 1388 apart → 1513 push, 1526 push, 1531 push, 1533 push; 1568 pressed → 1573 =, 1611 =, 1651 =; 1740 apart → 1775 push; 1767 cursor → 1779 =; 2108 groupActs → 2166 +=; 2109 groupUndos → 2163 +=; 2110 rowActs → 2158 +=; 2111 rowUndos → 2155 +=; 2112 mostInForce → 2172 =; 2113 deepest → 2173 =; 2114 redos → 2150 +=; 2115 groupRedos → 2167 +=; 2116 rowRedos → 2159 +=; 2117 splitGroups → 2168 +=; 2118 stackedRows → 2174 =; 2119 noAnswer → 2126 +=; 2120 groupedAfter → 2127 +=; 2121 notYourStep → 2128 +=; 2122 refused → 2125 push; 2133 last → 2147 = | 370 A append; 373 A append; 665 R set; 669 steps push; 824 steps push; 826 steps push; 829 steps push; 830 A append; 837 steps push; 843 steps push; 873 R set; 873 A append; 923 steps push; 945 steps push; 968 steps push; 974 steps push; 981 steps push; 1000 A append; 1001 R set; 1002 R set; 1032 steps push; 1040 steps push; 1044 steps push; 1067 A append; 1076 A append; 1097 steps push; 1102 steps push; 1109 steps push; 1124 steps push; 1142 A append; 1170 steps push; 1172 R set; 1177 steps push; 1179 R set; 1184 steps push; 1443 R set; 1468 R set; 1575 R set; 1589 R set; 1591 A append; 1639 R set; 1640 A append; 1642 A append; 1657 R set; 1658 A append; 1660 A append; 1819 R set; 1832 R set; 1907 A append |
| `packages/foundation/modeling/csv/src/internal/header.ts` | 51 problems → 57 push, 64 push; 52 headings → 61 push | 66 MutableHashMap set |
| `packages/foundation/modeling/xlsx/src/XlsxAddress.schema.ts` | 92 letters → 95 =; 127 n → 134 = |  |
| `packages/tooling/tool/cli/src/commands/Docs/LawsPage.check.ts` |  | 134 A append; 136 A append; 142 A append |
| `packages/tooling/tool/cli/src/commands/Docs/PlanStatus.check.ts` | 163 i → 163 ++, 170 ++, 174 ++; 169 rows → 174 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/EffectImports.check.ts` |  | 253 A append |
| `packages/tooling/tool/cli/test/CheckBaseline.test.ts` |  | 163 A append |
| `scratchpad/experiments/data-table/core/ObjectType/ObjectType.model.ts` |  | 131 R set; 132 R set |
| `scratchpad/experiments/data-table/table/Interpret.test.ts` |  | 389 A append |

## Effect 4.2.0

Checked `node_modules/effect/package.json` for the installed version and compared
`node_modules/effect/src/Reducer.ts` byte for byte with
`~/YeeBois/references/effect/effect/packages/effect/src/Reducer.ts`. The files matched.
The line numbers below apply to both.

| API | Source | Fit and constraints |
| --- | --- | --- |
| `Reducer<A>` | `Reducer.ts:56`, `Combiner.ts:43` | Extends `Combiner<A>` with an identity `initialValue: A` and `combineAll(Iterable<A>): A`. The seed, each input and the result share one type. An accumulator whose type differs from its input, such as a numeric column read from letters, needs a state fold or a prior mapping. The interface carries no error, environment or index. |
| `make(combine, initialValue, combineAll?)` | `Reducer.ts:120` | The default bulk operation is one left-to-right pass starting at the supplied identity. Empty input returns that same value. The constructor trusts the combine function and seed. Use immutable seeds because repeated invocations reuse the same reference. A custom bulk implementation replaces the whole traversal and must account for empty input and any ordering or iterator behavior the caller relies on. |
| `flip(reducer)` | `Reducer.ts:173` | Swaps the two arguments of `combine`, keeps the seed and derives a fresh default bulk fold. It changes operand order while still consuming the iterable forward. A custom bulk traversal or short-circuit is lost. XLSX uses this with `String.ReducerConcat` (`String.ts:2646`) to prepend digits emitted least significant first. |

`Number.ReducerSum`, `ReducerMultiply`, `ReducerMax` and `ReducerMin` live at
`Number.ts:1503–1584`. Multiply stops at zero in its custom bulk fold. That behavior also affects
cases involving signed zero, infinities or NaN, so it cannot replace arbitrary JavaScript
multiplication folds. `Boolean.ReducerAnd` and `ReducerOr` (`Boolean.ts:823,844`) use
the default traversal. Their combining functions use boolean expressions but the iterator
is still drained. `Struct.makeReducer` (`Struct.ts:1742`) derives the identity and
combiner field by field, with optional omission. The default bulk fold calls the
combined field operations, so it does not inherit each field's bulk shortcuts.
`Option.makeReducer` (`Option.ts:4614`) treats `None` as absence.
`Option.makeReducerFailFast` (`Option.ts:4692`) starts from `Some(initialValue)`
and stops at `None`. `Record.makeReducerUnion` and `makeReducerIntersection`
(`Record.ts:2368,2397`) combine whole records. The intersection reducer seeds
with an empty record, so its default bulk result is empty even for nonempty
input. Combining arrays or records by copying a growing accumulator can turn a
linear builder into a quadratic one.

## Dispositions

| Assigned file or helper | Disposition |
| --- | --- |
| `Models.runtime.ts` | Retained. `Headers.set` produces the request headers for a single conditional update. |
| `ImportsTwin.test.ts` | Retained. `Context.add` inserts the test session and the `HashMap.set` inside `Ref.update` seeds a long-lived draft service. The sequential request traversal already returns its results with `Effect.forEach`. |
| `ReaderPreferences.adapter.ts` | Retained. Drizzle's `set` builds a persistent preference update. |
| `ReviewFold.rules.ts` | Migrated `fold`. A persistent `HashMap` threads each decision through eligible patches in sorted group, part and per-part deduplicated row order. Replaying the keys through the restartable lazy patch projection preserves the returned record's first-insertion order. The projection runs twice at the same asymptotic cost, and patch application runs once. `foldRow` already folds from the row's own decision. |
| `TakeBackItems.test.ts` | Retained. The instrumented store captures commit counts at write time in a Ref and turns recording on across test phases. |
| `Conversation.test.ts` | Retained. `kept` simulates browser storage across calls to the stubbed API. The version-one seed is a fixed fixture. |
| `ReviewModelFoldChanged.fold.test.ts`, `ReviewModelFoldOnePerson.fold.test.ts`, `ReviewModelFoldTwoPeople.fold.test.ts` | Retained. Each property callback records run counts and tallies for a later test. The one-person callback also tracks its shortest and longest runs. |
| `reviewModelFold.ts`, `screenReads` | Migrated. Sequential `Effect.forEach` returns differences and the optional checkpoint from each press. The cursor is read immediately after the selected press. Final tail assertions and the existing seeded replay fold keep their order. |
| `reviewModelFold.ts`, `walk` | Migrated. `Effect.reduce` carries the last actor's touched rows and the tally through sequential presses. It reads the depth and group parts at the same press as before. Refusals are linked in constant time and read back in press order with an unfold and a reverse. |
| `reviewModelFold.ts`, `modelSide` and `liveReview` | Retained. Story steps, commands, snapshots, `expected`, `odd` and `apart` are callback recorders spanning individual calls and story execution. The row/group state, group coverage, history, readback keys, touched rows/groups, counters and actor/touch clocks belong to the simulated model or its cross-command instrumentation. `mark` queues readback callbacks on the existing story. `touchStep` and `follow` update the live touch clock, while `agrees` appends to the shared comparison recorder. `partsOf`, `verdict`, the known-state readback and the resumed event traversal already use returned folds or collection transforms. |
| `csv/src/internal/header.ts` | Migrated. `A.mapAccum` tracks the first physical field for each heading in a persistent `HashMap`. `A.separate` preserves the order of findings and headings. Mapping to indexed fields before skipping holes preserves the former sparse-array traversal. The record projection still fills missing values and creates own keys. |
| `XlsxAddress.schema.ts` | Migrated both directions. `Iterable.unfold` and the flipped string reducer emit the encoded reference. The decoder checks the prefix only through the first invalid letter, carries the same schema issue on failure, and folds accepted digits left to right before the schema's existing bound check. |
| `LawsPage.check.ts` | Already pure. `listsOf` returns new fold state for each line and preserves the pending list across continuation lines. |
| `PlanStatus.check.ts` | Migrated table rows with `A.unfold`, stopping at the first line that fails to decode as a row. The outer generator still uses a physical-line cursor so the terminating line can be considered as the next heading. |
| `EffectImports.check.ts` | Already pure. Sequential per-file effects return their findings and the final append adds the summary to the returned array. |
| `CheckBaseline.test.ts` | Retained. The launch stub records each subprocess and the staged file contents at launch time in a Ref. |
| `ObjectType.model.ts` | Already pure. `R.set` extends an input property record at two known keys for a schema projection. |
| `Interpret.test.ts` | Retained. The append derives a fixture from existing rows and the operator loop registers tests. |

## Focused proof

- Catalog web's full `fold` project passed all 19 tests across four files
  with the default property run counts. This exercised generated checkpoint
  replay and all three seeded tallies.
- Catalog domain `ReviewFold.property.test.ts` and `TakeBackItems.test.ts`
  passed all 25 tests. The fold properties compare row and whole-import
  decisions across groups and own updates.
- CSV `Csv.behavior.test.ts` passed all 40 tests after the shared parser
  migration settled, including the 100,000-heading projection, diagnostic order
  and special keys. The CSV source TypeScript project also passed.
- XLSX `XlsxSchemas.property.test.ts` passed all 106 tests, including the
  column address round trips, case normalization and worksheet bounds.
- CLI `PlanStatus.test.ts` and `LawsPage.test.ts` passed all 10 tests
  after the neighboring plan reader's missing import was fixed.
- The final package-level TypeScript runs passed for catalog domain source,
  catalog web tests, CSV source and XLSX source. The CLI source project still
  reported diagnostics in `AlchemyCeiling.rules.ts`, `DocSource.rules.ts`,
  `Examples.task.ts` and `DocLaw.task.ts` on the shared worktree.
- The five changed TypeScript files passed the formatter check. The assigned
  patch passed `git diff --check`.
