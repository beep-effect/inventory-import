---
type: Research
title: Iterable review sites
description: Baseline seed and write locations assigned to the Iterable module reviewer.
---

# Iterable review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/test/server/WriteLimits.slow.test.ts` |  | 660 A append |
| `apps/inventory/test/web/Shell/session.test.ts` | 146 onPurpose → 147 push; 270 drawn → 272 push; 271 members → 273 push; 295 members → 296 push; 534 sent → 539 push; 741 server → 746 push, 755 push, 792 =; 1139 server → 1157 push, 1166 push, 1211 = | 155 registry set; 185 page.registry set; 222 t.registry set; 226 t.registry set; 235 t.registry set; 312 MutableRef set; 313 MutableRef set; 339 t.registry set; 397 t.registry set; 439 MutableRef set; 440 MutableRef set; 480 t.registry set; 559 registry set; 563 registry set; 603 registry set; 641 MutableRef set; 831 t.registry set; 850 t.registry set; 871 t.registry set; 928 MutableRef set; 929 MutableRef set; 940 MutableRef set; 952 MutableRef set; 953 MutableRef set; 963 MutableRef set; 971 MutableRef set; 972 MutableRef set; 977 t.registry set; 981 t.registry set; 985 MutableRef set; 1010 t.registry set; 1256 t.registry set; 1279 browser.registry set; 1343 MutableRef set; 1345 MutableRef set; 1348 t.registry set |
| `apps/model/src/ConfirmPlanSweep.host.ts` | 111 index → 111 += | 92 Context add |
| `packages/access/web/src/People/AddPerson.atoms.ts` |  | 37 get set; 47 get set; 48 get set |
| `packages/catalog/contract/src/Import/values/DecisionDelta.value.ts` | 24 conflicts → 29 push |  |
| `packages/catalog/domain/test/TakeBackHosted.test.ts` | 103 warned → 106 push |  |
| `packages/catalog/host/src/internal/importLists.ts` |  | 445 db         .update(importDraft) set; 476 db         .update(importDecision) set; 499 db         .update(importDraft) set; 735 db         .update(importDraft) set |
| `packages/catalog/host/test/Answerer.test.ts` |  | 57 A append; 58 A append; 71 Context add |
| `packages/catalog/web/test/Catalog/LazyScreen.test.ts` | 36 reloads → 37 push; 76 warnings → 81 push |  |
| `packages/catalog/web/test/support/modelWorld.ts` |  | 83 HashMap set |
| `packages/client/test/Optimistic.atoms.test.ts` | 174 dependentReads → 222 ++; 175 reads → 185 ++; 177 retried → 256 push; 178 finalized → 200 push, 235 push; 180 answered → 242 push; 181 refused → 247 push; 182 answers → 209 push | 195 MutableHashMap set; 212 MutableHashMap set; 274 registry set; 299 registry set |
| `packages/foundation/modeling/xlsx/test/oracle.property.test.ts` |  | 107 A append |
| `packages/foundation/primitive/cli-help/src/Walk.rules.ts` |  | 30 A append |
| `packages/foundation/primitive/locale/src/Issue.schema.ts` | 119 errors → 151 push, 202 push; 121 visited → 134 += |  |
| `packages/foundation/ui-system/ui/src/TableSearch.runtime.ts` |  | 145 registry set; 228 registry set; 239 registry set |
| `packages/review/src/Region/RegionTable.runtime.ts` |  | 130 HashSet add; 314 registry set; 398 registry set; 401 registry set; 459 registry set; 493 registry set; 514 registry set |
| `packages/tooling/tool/cli/src/commands/Check/CheckSummary.task.ts` |  | 164 A append |
| `packages/tooling/tool/cli/src/commands/Decisions/Decisions.rules.ts` |  | 210 A append; 215 A append; 215 A append; 253 A append |
| `packages/tooling/tool/cli/src/commands/Decisions/Decisions.task.ts` | 173 unconfirmed → 200 push; 174 confirmed → 199 push; 175 confirmedLegacy → 203 push; 176 legacy → 207 push | 90 A append; 383 A append |
| `packages/tooling/tool/cli/src/commands/Docs/PacketGoals.task.ts` | 102 inherited → 122 =; 103 findings → 131 push, 133 push, 140 push; 110 prior → 113 =; 188 specEdits → 292 push; 189 readmeEdits → 344 push; 190 seen → 248 =; 250 statement → 252 =, 275 =, 286 = | 122 HashSet add; 248 HashSet add |
| `packages/tooling/tool/cli/src/commands/Laws/DocOverloads.check.ts` | 103 count → 106 +=, 118 +=; 212 programBindings → 299 set; 221 bindings → 239 set; 222 readers → 227 set | 311 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/atomNamesCode.ts` |  | 373 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/defaultsCode.ts` | 560 found → 571 push; 562 pending → 566 pop, 579 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/internal/scriptsCode.ts` | 141 at → 147 +=, 151 +=, 157 +=; 375 places → 384 push; 376 at → 380 +=, 386 = |  |
| `packages/tooling/tool/cli/test/CreatePackageParity.test.ts` |  | 257 A append |
| `scratchpad/experiments/data-table/table/Kit.ts` |  | 340 ValueTypes add; 343 HashMap set |
| `scratchpad/experiments/data-table/table/ViewGestures.property.test.ts` |  | 222 A append |

## API and source

The local reference is `/home/elpresidank/YeeBois/references/effect/effect/packages/effect/src/Iterable.ts` at
`0b60d24d116849917a0c10af76f05045e72d5470`. The installed package reports `4.2.0` in
`node_modules/effect/package.json`. The table gives export lines in the reference and the installed
`node_modules/effect/src/Iterable.ts` respectively. The installed copy includes additional overload documentation.

| Operation | Reference / installed | Return type and behavior |
| --- | --- | --- |
| `makeBy`, `range`, `replicate`, `repeat`, `forever` | 59 / 59, 99 / 99, 128 / 128, 152 / 192, 177 / 255 | JavaScript `Iterable<A>`. The constructor callback is indexed and lazy. `range` includes both ends and returns one value for descending bounds. `makeBy` and `replicate` normalize an explicit length to at least one. Omitted length in `makeBy` and omitted end in `range` mean unbounded. `repeat` asks its source for another iterator each time. |
| `fromRecord`, `empty`, `of`, `unfold` | 195 / 273, 1421 / 3090, 1459 / 3128, 2115 / 4438 | `fromRecord` lazily yields own enumerable string-key entries. `empty` returns a shared empty iterable and `of` wraps one value. `unfold<State, Value>` steps through an `Option<readonly [Value, State]>` and stops at `None`. Each new iterator starts at the seed. |
| `map`, `flatMap`, `flatten`, `append` | 1495 / 3164, 1567 / 3290, 1611 / 3410, 289 / 441 | Lazy and ordered. `map` receives the iteration index. `flatMap` maps and drains each inner iterable before reading the next input. `append` extends a sequence lazily. |
| `filter`, `filterMap`, `filterMapWhile`, `getSomes` | 1931 / 3902, 1684 / 3483, 1747 / 3644, 1787 / 3758 | `filter` supports predicates and refinements. `filterMap` accepts an indexed `Result` callback and skips failures. `filterMapWhile` ends on the first failure. `getSomes` collects values from an iterable of `Option`s. Adapt a unary Option reader with `Filter.fromPredicateOption`. |
| `take`, `takeWhile`, `drop`, `head`, `findFirst` | 585 / 947, 643 / 1075, 701 / 1277, 502 / 864, 767 / 1411 | `take` pulls at most its normalized count and doesn't request the next value to finish. `takeWhile` reads the first rejected input. `drop` advances through the omitted prefix. `head` and `findFirst` return an `Option` and stop after finding an answer. |
| `chunksOf`, `groupWith`, `groupBy`, `dedupeAdjacentWith`, `countBy` | 1172 / 2594, 1239 / 2739, 1366 / 2938, 2297 / 4806, 2511 / 5268 | `chunksOf` and `groupWith` emit nonempty arrays. `groupWith` and `dedupeAdjacentWith` use the supplied equivalence for their sequential grouping. `groupBy` eagerly returns a record with nonempty arrays in encounter order, keyed by string or symbol. Finite key unions can have absent groups. `countBy` eagerly counts matching elements. |
| `zipWith`, `cartesianWith`, `scan`, `reduce`, `forEach` | 949 / 2109, 2413 / 5008, 393 / 699, 2239 / 4646, 2178 / 4501 | `zipWith` matches by position, while `cartesianWith` repeats a traversal of the right input. `scan` lazily yields the seed and each subsequent state. `reduce` consumes the input and returns the final state. `forEach` is a terminal side-effect API. |

The module operates on the built-in iterable and iterator protocols. Arrays, generators, maps and other
iterator-producing values keep their own equality and consumption rules. Most combinators are dual. The ordinary
iterator wrappers used here expose `next` without forwarding `return`. A resource-backed generator that requires
cleanup on early exit should keep its resource lifetime in its owning scope, or use an API that closes its source.
`isEmpty` and `head` call `next`. Probing either before consuming a generator can lose an element. Lazy
combinators can run a callback again on repeatable input or see an exhausted one-shot input. Materialize once when
the caller needs an array or more than one pass.

For effectful reads, `Effect.forEach` with `concurrency: 1` collects in order and stops on the first typed failure.
Its implementation is in installed `node_modules/effect/src/internal/effect.ts:5073` and `:5132`.
`Effect.reduce` at `:4874` takes a lazy seed and runs one effect at a time. It normalizes the input to an array
before interpretation and is a fit for the already-materialized packet and table rows in this lane. An effectful
fold over a lazy source may require a streaming traversal if the position of pulls relative to failures matters.

## Site dispositions

| File | Disposition and behavior |
| --- | --- |
| `WriteLimits.slow.test.ts` | Already pure. The append substitutes a deliberately repeated row identifier in a fixture. The maximum-length calculation already folds a scalar. |
| `Shell/session.test.ts` | Retained event, subscription and HTTP histories. Browser and fake server callbacks run at different times, and tests observe ordering across those calls. Registry and mutable refs represent route, session, cookie, test refusal, pending request and atom state. The two server arrays are histories held by a test double. |
| `ConfirmPlanSweep.host.ts` | Retained the page cursor and step number. They name and resume Cloudflare workflow tasks, with each next page depending on the prior page. The candidate traversal already uses sequential `Effect.forEach` with discarded results. The one context extension injects a service. |
| `AddPerson.atoms.ts` | Retained the drawn-form atom and resets. They persist between separate open and close actions. |
| `DecisionDelta.value.ts` | Migrated to lazy filter, bounded take and issue construction. Keeps clear-row order and checks only as far as the first conflict or the wire limit plus one. Materializes the same array of schema issues. |
| `TakeBackHosted.test.ts` | Retained the WARN logger history. The logger records independently emitted messages and annotations. |
| `importLists.ts` | Retained the Drizzle writes. Their `set` calls build persisted updates and optimistic concurrency conditions. |
| `Answerer.test.ts` | Retained request and span histories in mutable refs. Service interception and spans can happen across distinct calls. `Context.add` supplies those refs to the test. |
| `LazyScreen.test.ts` | Retained reload and warning callback histories. Assertions observe calls made by the browser stub and a logger over time. |
| `modelWorld.ts` | Retained the test world's persistent comparison state, updated by one operation for later requests. |
| `Optimistic.atoms.test.ts` | Retained callback counters and histories for reads, retries, finalizers, successes and failures. Pending Deferreds are test synchronization handles. The mutable map is the test world's store and registry writes drive the lifecycle under test. |
| `oracle.property.test.ts` | Already pure. The append adds one worksheet label to a generated fixture. Traversal callbacks assert results and do not build an aliased output collection. |
| `Walk.rules.ts` | Already pure. One append extends the parent command path supplied to a recursive transform. |
| `Issue.schema.ts` | Migrated diagnostic output to a depth-first generator consumed once. Visited count, accepted count and byte budget govern traversal and remain local to that consumption. Preserves outer-check precedence, path and node guards, issue count and byte limits, visit order and the fallback diagnostic when the first candidate cannot fit. |
| `TableSearch.runtime.ts` | Retained atom updates because the search box transitions between idle and pending on separate actions and observes the live table value. |
| `RegionTable.runtime.ts` | Retained persistent selection toggling, navigation transitions and registry dispatch. Ordered `keepAct` writes dispatch commands into the region one by one. |
| `CheckSummary.task.ts` | Already pure. Existing `Effect.forEach` collects the report rows. The trailing append adds one summary to an existing array. |
| `Decisions.rules.ts` | Already pure. `entriesOf` builds groups through immutable array transforms. `diffLines` consumes one matching addition for each removal and returns the first unmatched removal. A plain set difference would erase matching duplicate counts. |
| `Decisions.task.ts` | Migrated the four mutable output arrays to one lazy classification and eager grouping. Headings and counts keep their explicit order, classified lines keep input order, and absent groups still have a zero count. The two isolated appends already construct fresh arrays. |
| `PacketGoals.task.ts` | Migrated inverse diagnostics to sequential `Effect.forEach` and derived the same inherited HashSet and ordered line array. The migration plan threads the same seen-path set and two edit chains through sequential `Effect.reduce` calls. The chains prepend in constant time and materialize once in encounter order. This preserves duplicate checks before file reads, first typed failure, specification edits before README edits, and validation before replacement. The link fold consumes regex matches once and applies the replacements in encounter order. The two file-write passes remain sequential effects. |
| `DocOverloads.check.ts` | Migrated declaration bindings to ordered entry projection consumed by the native `WeakMap` constructor, preserving identity and last binding for duplicate keys. The walker keeps TypeScript's node/array callback order, uses only one iterator per open level and uses callback buffering only to bridge TypeScript's child API. `programBindings` and `readers` are identity caches. The arity count checks one example and returns at the first unsupported spread. The signature callback tells the caller which documentation it already read. |
| `atomNamesCode.ts` | Already pure. The cited append derives an augmented import list with one value. |
| `defaultsCode.ts` | Migrated findings to an iterable filter-map of preorder AST visits, then the existing stable line sort. The stack controls traversal depth and keeps ancestors available to the classifier. |
| `scriptsCode.ts` | Migrated workflow findings to `Iterable.unfold` and flatten. The next cursor skips scalar bodies but still reads nested mapping keys, preserving one-based coordinates and the order of two findings from one run step. The earlier `bunRuns` cursor handles flags and returns a single first answer, so it is parser state. |
| `CreatePackageParity.test.ts` | Already pure. Its append adds `package.json` to a calculated shell file list. The outer loop registers distinct tests. |
| `Kit.ts` | Already pure. The fold starts from the caller's kit and uses the result of registration to determine whether to extend each immutable index. |
| `ViewGestures.property.test.ts` | Already pure. The cited append builds an oracle array for one assertion. Existing folds apply gestures to supplied state or calculate scalar totals. |

## Checks and trait notes

- The locale and catalog contract package type checks passed. `Issue.property.test.ts` passed three tests, including the multibyte response budget and oversized-path fallback. `DecisionBounds.test.ts` and `Decision.property.test.ts` passed 28 tests.
- The app's fast `test/server/Security.test.ts` passed 16 tests, including the request-level set-and-clear finding and bounded response path.
- The final focused CLI run passed 155 tests across `PacketGoals`, `DecisionsChoice`, `Scripts`, `Defaults`, `DocLaw`, `DocLaws` and `DocExtract`. It covered repeated migration, malformed migration input, documentation overloads across files, the workflow block boundary and AST classification. The CLI package type check produced no diagnostics in the files edited by this lane. Other files in the shared migration still had diagnostics on that run.
- Check whether laziness changes predicate work, iterator closure, or the moment an error occurs. Bounded validators need the same consumption boundary, including the extra candidate that signals truncation.
- Keep the old representation and identity rules at the collection boundary. An ordered entry producer can build a native WeakMap without changing key equality or repeated-key precedence.
- A parser cursor, AST stack, per-run budget and duplicate guard carry traversal state. Return the collected values separately. A sequential effectful fold can carry an explicit duplicate guard with its result while retaining the first failing effect.
