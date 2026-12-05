---
type: Research
title: Match review sites
description: Baseline seed and write locations assigned to the Match module reviewer.
---

# Match review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/src/commands/Journey/GridKeys.command.ts` |  | 131 A append; 145 A append; 148 A append |
| `apps/inventory/cli/test/Parity.test.ts` |  | 59 MutableRef set; 63 A append |
| `apps/inventory/src/api/v1/Api.contract.ts` |  | 162 HttpApiGroup.make("system") add; 190 HttpApi.make("inventory")   .add(SystemApi)   .add(IdentityApi)   .add(ActivityApi)   .add(ImportsApi)   .add(ItemsApi)   .add(Peo add; 190 HttpApi.make("inventory")   .add(SystemApi)   .add(IdentityApi)   .add(ActivityApi)   .add(ImportsApi)   .add(ItemsApi) add; 190 HttpApi.make("inventory")   .add(SystemApi)   .add(IdentityApi)   .add(ActivityApi)   .add(ImportsApi) add; 190 HttpApi.make("inventory")   .add(SystemApi)   .add(IdentityApi)   .add(ActivityApi) add; 190 HttpApi.make("inventory")   .add(SystemApi)   .add(IdentityApi) add; 190 HttpApi.make("inventory")   .add(SystemApi) add; 190 HttpApi.make("inventory") add |
| `apps/inventory/src/web/Activity/ActivityPage.screen.tsx` | 60 next → 61 set |  |
| `apps/model/test/fixtures/SweepWorker.ts` | 83 authorizations → 86 += |  |
| `packages/access/host/test/AccessD1.slow.test.ts` |  | 372 people add; 427 DateTime add; 505 Headers set; 511 Headers set |
| `packages/catalog/domain/test/ConfirmPlanExpiry.story.test.ts` |  | 169 DateTime add; 232 DateTime add |
| `packages/catalog/domain/test/CreateItems.test.ts` |  | 361 A append |
| `packages/catalog/domain/test/support.ts` | 146 uploads → 172 += | 71 Context add; 158 MutableHashSet add |
| `packages/catalog/web/src/Notices/Notices.atoms.ts` |  | 44 ctx set |
| `packages/catalog/web/src/Review/MatchNotices.atoms.ts` |  | 137 ctx set |
| `packages/catalog/web/test/Match/ModelColumnMatch.test.ts` | 135 keptAlive → 166 push | 123 MutableHashMap set; 190 registry set; 227 registry set; 251 registry set |
| `packages/catalog/web/test/Review/reviewHonesty.test.ts` | 89 registry → 90 set; 113 registry → 114 set | 496 registry set; 507 registry set; 547 registry set; 548 registry set |
| `packages/catalog/web/test/Upload/UploadMachine.test.ts` | 179 rows → 181 += | 180 chars += |
| `packages/client/test/StoredKeys.test.ts` | 139 heard → 140 push | 32 asked.names push; 37 asked.names push |
| `packages/foundation/modeling/csv/src/internal/encoding.ts` | 17 i → 21 +=, 44 +=; 24 need → 27 =, 30 =, 33 =; 25 min → 28 =, 31 =, 34 = | 38 k += |
| `packages/foundation/ui-system/form/test/FormHook.test.ts` |  | 69 happened.steps push; 500 registry set; 549 registry set; 558 happened.steps push; 563 happened.steps push; 651 happened.steps push; 656 happened.steps push |
| `packages/kernel/test/Kernel.test.ts` | 132 logged → 134 = |  |
| `packages/ontology/test/ReasonMachine.test.ts` |  | 194 A append; 214 A append; 215 Ref set; 218 A append; 229 A append; 242 A append; 256 A append; 259 A append; 263 A append; 265 A append; 272 A append; 273 Ref set; 300 A append; 362 Ref set; 363 Ref set; 364 Ref set; 393 Ref set; 394 Ref set; 395 Ref set; 437 Ref set; 438 Ref set; 472 Ref set; 475 Ref set; 488 Ref set; 489 Ref set; 510 Ref set; 511 Ref set; 530 Ref set; 531 Ref set; 533 Ref set; 534 Ref set; 551 Ref set; 552 Ref set; 554 Ref set; 555 Ref set; 567 Ref set; 569 Ref set; 584 Ref set; 585 Ref set; 586 Ref set; 603 Ref set; 604 Ref set; 605 Ref set; 606 Ref set; 629 Ref set; 630 Ref set; 631 Ref set; 642 Ref set; 643 Ref set; 749 Context add; 750 Context add; 813 Ref set; 882 Ref set; 883 Ref set |
| `packages/tooling/tool/agent-record/src/OutcomeRates.task.ts` | 102 readings → 125 push |  |
| `packages/tooling/tool/cli/src/commands/Decisions/Decisions.check.ts` | 185 files → 203 push; 186 irregular → 204 push, 206 push |  |
| `packages/tooling/tool/cli/src/commands/Docs/DocLoopFix.rules.ts` | 72 parts → 75 push, 76 push, 78 push; 200 replacements → 227 push; 210 stretches → 222 push |  |
| `packages/tooling/tool/cli/src/commands/EffectIdioms/EffectIdiomsRender.rules.ts` |  | 141 A append |
| `packages/tooling/tool/cli/src/commands/Scratch/Scratch.task.ts` |  | 1269 A append |
| `packages/tooling/tool/cli/test/Sync.test.ts` |  | 39 A append; 51 R set |
| `scratchpad/experiments/data-table/EveryType.test.ts` | 60 registry → 71 set, 73 set |  |
| `scratchpad/experiments/data-table/table/FormatChoice.matrix.test.ts` |  | 258 A append |

## Match in the reference and the installed package

Compared `packages/effect/src/Match.ts` in the local Effect reference at `0b60d24d116849917a0c10af76f05045e72d5470` with `node_modules/effect/src/Match.ts` in installed Effect 4.2.0. The export declarations start with the same names, and both copies of `src/internal/matcher.ts` are byte-identical. The public source has different documentation line offsets.

| Applicable API and type | Reference line | Installed line | Judgment |
| --- | --- | --- | --- |
| `Matcher`, `TypeMatcher`, `ValueMatcher`, `Case` | 118, 160, 213, 256 | 118, 160, 213, 256 | The types track input, previous filters, remaining input, accumulated *return type*, and the selected value or arguments. They describe selecting one case per input. |
| `type`, `fn`, `value`, `valueTags`, `typeTags`, `withReturnType` | 371–599 | 371–742 | Build a reusable matcher with `type`, pass and forward multiple arguments with `fn`, or dispatch a provided value with `value`. Tag shorthands require a complete handler table. Put `withReturnType` first to constrain handler returns. A matcher returning an Effect selects the Effect value. The caller or traversal runs it. |
| `when`, `whenOr`, `whenAnd`, `not` | 676–810, 1523 | 819–953, 1666 | Use ordered, first-match dispatch over predicates, refinements, and patterns. The handlers receive the matching original input. `Types.WhenMatch`, `NotMatch`, `AddWithout`, and `ApplyFilters` implement narrowing and coverage (reference 2477, 2519, 2763, 2830 and installed 2620, 2662, 2906, 2973). |
| `whenFilter` | 883 | 1026 | Takes a `Filter.Filter<Input, Pass, Fail>`, calls the handler with `Pass`, and leaves the type of remaining input intact. A failed filter continues with the original input. The internal implementation consumes the cached success after the guard, so ordinary matching extracts once (internal lines 317–356). |
| `discriminator`, `discriminatorStartsWith`, `discriminators`, `discriminatorsExhaustive`; `tag`, `tagStartsWith`, `tags`, `tagsExhaustive`; `literals`, `literalsExhaustive` | 939–1468 | 1082–1611 | Use for external tagged or finite literal input. Retain an owning schema union or LiteralKit matcher where present. Prefix handlers need a compatible discriminant and overlap follows case order. Handler tables use own-key lookups (internal lines 420–502). |
| `SafeRefinement`, `is`, primitive and instance predicates | 2425, 1622, 1655–2157 | 2568, 1765, 1798–2300 | Check coverage as well as guard behavior. `nonEmptyString` and `instanceOf` narrow their successful handlers without ruling the whole type out of subsequent cases. `instanceOfUnsafe` asserts that broader coverage at the type level. |
| `orElse`, `orElseAbsurd`, `result`, `option`, `exhaustive` | 2201–2386 | 2344–2529 | `result` preserves unmatched input in the failure, `option` drops it, and `orElse` handles it. `exhaustive` requires the remaining type to be `never`. Exhaustive and absurd terminators throw if reached with an unmatched runtime value (internal lines 560–675). |

`Match.value` evaluates a matching case when it is added and ignores later cases once matched. `Match.type` stores cases and evaluates them in order after termination when called (internal lines 35–106, 596–628). Array patterns are prefix patterns, object patterns check the presence and value of the named keys, and literal comparison uses strict equality. These differ from collection equality and membership (internal lines 135–212). None of the accepted builders benefits from a new Match dispatcher. Each needs a collection traversal, a dependent fold, or the existing scalar predicates.

## Disposition of assigned files

The baseline rows above are reconciled below. Inspected empty literals and factories, reference and registry updates, aliased callback state, array-producing helpers, loops, and reducer seeds.

| File | Disposition |
| --- | --- |
| `GridKeys.command.ts` | Retained the shared failure recorder. Browser `pageerror` and console callbacks append while `typeOne` can append a wrong-cell line, including events before the key loop and through close. Collecting the case results separately would change the observed event order. The sequential passes already collect with `Effect.forEach`. |
| `Parity.test.ts` | Retained the filesystem callback recording writes and the `ensuring` snapshot. `kept` and `committed` are read across execution and finalization. The snapshot reads and decoding already use sequential traversals. |
| `Api.contract.ts` | The `add` calls compose explicit HTTP endpoint and group definitions. There is no traversal seed. |
| `ActivityPage.screen.tsx` | `next.set` changes one query parameter on a copy of the existing search params for a navigation callback. |
| `SweepWorker.ts` | Retained span callback count, retry attempt count, and fixture plan-store state. They are read across independent attempts and workflow execution. |
| `AccessD1.slow.test.ts` | The add/set hits are an access service call, a date offset, and persistent Headers construction. Loops assert against service responses. |
| `ConfirmPlanExpiry.story.test.ts` | Date offsets and an assertion loop over case variants. No output builder. |
| `CreateItems.test.ts` | `commitsAtWrite` records a snapshot from the injected row-store write callback. The fixture rows already use `A.makeBy`. |
| catalog domain `support.ts` | `uploads` and `taken` coordinate unique fixture allocation across calls. `Context.add` binds the service. |
| `Notices.atoms.ts` | Dismissal callback writes a filtered value to the member's stored atom. |
| `MatchNotices.atoms.ts` | Dismissal callback reads and writes member/import state, deduping the existing keys. |
| `ModelColumnMatch.test.ts` | Storage callbacks close over a mutable map, the fetch double records keepalive, and the registry sends actions across requests. |
| `reviewHonesty.test.ts` | Registry writes configure locale and trigger download actions. The assertion loops consume existing fixtures. |
| `UploadMachine.test.ts` | Migrated the zero-seeded row total for the changing piece sizes to `Iterable.range` and `Iterable.reduce`. Assertions still run once per piece in order and the final total is the same. Lazy piece generation keeps constant auxiliary space. Other fixtures, state transitions, and scalar sums already use direct or pure operations. |
| `StoredKeys.test.ts` | Retained callback logs `asked.names` and `heard`, their test reset, and the `kept`/`tab` records mutated by the storage double. |
| CSV `encoding.ts` | Byte cursor and continuation-code register implement a short-circuiting UTF-8 validator. They track a variable-width scan and return the first invalid lead offset. No collection or full-traversal result is built. |
| `FormHook.test.ts` | `happened.steps` records draw, look, and focus across callbacks. Registry writes change mounted form state. |
| `Kernel.test.ts` | `logged` holds the latest annotations delivered through the logger callback. |
| `ReasonMachine.test.ts` | Retained operation/abort-signal logs shared by injected services, the scoped finalizer's release counter, and process/filesystem state configured and reset across runs. `Context.add` provides services. |
| `OutcomeRates.task.ts` | Migrated `readings` to `Effect.forEach` with concurrency 1. Rework reader, decoding and pin validation, main checks, and setting labels still run in that order for each merge. Failure stops later readers. The per-reading Option is local conditional state. The final cohort loop prints without collecting. |
| `Decisions.check.ts` | Migrated `files` and `irregular` to sequential `Effect.filterMapEffect` and `A.partition`. Only accepted classifications are collected, so storage stays proportional to findings. The filter's skipped Result and the Effect's `RepoError` are distinct. Keep sorted output, duplicate paths, stat/exists order, and failure before the next member. `frozenLogs` uses an empty record directly as the missing-file value. |
| `DocLoopFix.rules.ts` | Migrated `parts` to depth-first `Iterable.unfold` over indexed frames with flat emission, preserving node kind, optional token text, children and end marker, and skipping JSDoc subtrees. The traversal stays linear without repeated copying of subtree arrays. Migrated `replacements` with sequential `Effect.forEach`. Migrated `stretches` with `Effect.reduce` and constant-time prepend of prior spans. The overlap existence check visits prior spans newest first and returns the same diagnostic. Other checks keep their per-edit order. Distinct span starts follow from nonempty, nonoverlapping evidence, and `spliced` sorts them right to left. The worst-case pairwise overlap cost remains quadratic with linear storage. |
| `EffectIdiomsRender.rules.ts` | One pure append of a generated README to the already mapped slices. |
| `Scratch.task.ts` | One pure append of the type-check finding to completed structure findings. The other traversals already compose returned arrays or discard effects where applicable. |
| `Sync.test.ts` | Path parts and character counts are already pure folds using `A.append` and `R.set`. The path fold carries parent-navigation/invalid state. The count fold is test-only and keyed by the observed character. |
| `EveryType.test.ts` | Registry stores filter and visibility preferences and the test reads them back across separate actions. |
| `FormatChoice.matrix.test.ts` | One pure append of the received row to the existing fixture before mapping. |

## Focused proof

- CLI `bun run vitest run test/DocLoopFix.test.ts test/Decisions.test.ts test/DecisionsChoice.test.ts test/DecisionsFrozen.test.ts` passed all 146 tests. The fixer tests exercise AST fingerprints, overlapping evidence, boundaries, stale targets, and Unicode. The decision suites exercise regular and irregular paths, symlinks, frozen logs, and choice rules.
- Catalog web `bun run vitest run --project fast test/Upload/UploadMachine.test.ts` passed all 18 tests. The changing-piece case checks each intermediate estimate and the final count.
- Agent-record `bun run vitest run test/Outcomes.test.ts test/MergeLinks.test.ts` passed all 3 tests with the worktree's root `node_modules/.bin` explicitly prepended to `PATH` for the nested `beep-cli` invocation. Earlier runs without that prefix returned both known-model rework readings as unknown.
- `Sync.test.ts` passed all 13 tests on the final run. An earlier shared-worktree run hit an unavailable `Str.concatAll` call in `Sync.rules.ts`.
- The adjacent CLI `Rework.test.ts` still reported rework for a planned next step in its standalone fixture.
- CLI and agent-record `bun run tsrs -p tsconfig.json` reported errors in other files in the shared worktree. Neither reported a diagnostic in the edited CLI or agent-record files. Formatting and whitespace were checked on the edited TypeScript files.
