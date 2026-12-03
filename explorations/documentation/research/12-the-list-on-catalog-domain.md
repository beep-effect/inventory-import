---
type: Research
title: "The category list on catalog-domain: where the thirteen values landed, and what was hard to place"
description: "The thirteen @category values placed on every export of packages/catalog/domain (1,029 records, 405 twins left without a block): the count per value, generated against read by hand, how today's tags moved, every export that was hard to place grouped by the reason, and the evidence that rewrites the decision tests of getters, converting and constructors."
from: explorations/documentation
---

# The category list on catalog-domain

Done on 2026-12-03 in the worktree `.claude/worktrees/doc-standard-1` (branch `doc-standard/step-1-categories`, cut
from `main` at `d7a33b60`); the tags are commit `75c780e0`. This is the first step of `doc-standard`: the list of
[the category list decision](../decisions/2026-12-03-the-category-list-is-thirteen-values.md) placed by hand, under
[a category is the role](../decisions/2026-12-03-a-category-is-the-role-and-kind-and-form-are-generated.md) and
[one record per shape](../decisions/2026-12-03-a-shape-is-one-record-and-every-export-has-a-category.md). What it
found rewrites the three weak tests, in
[the tests of getters, converting and constructors](../decisions/2026-12-03-the-tests-of-getters-converting-and-constructors.md).

## Method, and what it does not cover

- **Scope.** Every top-level `export` declaration in the 289 files of `packages/catalog/domain/src`, the two
  `internal/` folders included (their exports are module exports, though `package.json` closes them): 1,434
  declarations. The four `export { … } from` lines of `Review/Review.rules.ts` re-export values whose records sit at
  their own declaration; they carry no block. No file of the package is the vendored kit's.
- **Twin.** A `type`, `interface` or `namespace` that shares its name with a `const` or `class` of the same file. 405
  of the 1,434 are twins. Each lost its doc block (401 had one, 142 of them with a `@category`); the remaining 1,029
  records carry exactly one `@category` each.
- **Tool.** A throwaway census in the session's scratchpad (not committed): it listed each declaration with its
  form, its initializer's head and its block, proposed a value where the declaration's form decides it, and wrote the
  tags back. Every value it did not decide (418) was read with the declaration's code and summary and placed by hand.
  The commit changes doc comments only: every added or removed line of its diff is a comment line.
- **What it does not cover.** No law, no generator, no model. "Generated" below means the form decided the value
  for this reading; the generator that will do it is step 7. The `@since 0.0.0` tags stay for step 10's fixer. Prose
  in the blocks was not judged.

## Count per value

| Value | Decided by the form | Read by hand | Total |
| --- | ---: | ---: | ---: |
| models | 337 | 39 | 376 |
| properties | 169 | 10 | 179 |
| getters | 0 | 105 | 105 |
| combinators | 0 | 62 | 62 |
| services | 41 | 5 | 46 |
| errors | 31 | 14 | 45 |
| predicates | 0 | 44 | 44 |
| constants | 1 | 41 | 42 |
| converting | 0 | 35 | 35 |
| layers | 32 | 1 | 33 |
| formatting | 0 | 28 | 28 |
| constructors | 0 | 21 | 21 |
| programs | 0 | 13 | 13 |
| **All** | **611** | **418** | **1,029** |

- **What the form decided (611).** A schema class (`S.Opaque`, 150) or a schema value (`S.*`, `LiteralKit`, a
  `mapMembers`, a `.pipe` of a schema: 115); a block class of the domain kit (`Domain.Event` 20, `Domain.Command` 18,
  `Query` 6, `Aggregate` 4, `Decision` 4, `Api` 3, `Projection` 3, `Saga` 2, `Policy` 2, `Model`, `Stream`, `View` one
  each); a non-twin `interface` (7) as `models`. A `Domain.Rejection` (31) as `errors`. A `Context.Service` (19), its
  `…Shape` interface (19), `Domain.RequestContext`, `RpcMiddleware.Service` and a `Context.Reference` (one each) as
  `services`. A `Layer.Layer` type (17) or a `Layer.*` or `.toLayer(…)` initializer (15) as `layers`. A const typed
  `Rule` (120), `Asked` (24), `Sometimes` (16) or `Invariant` (9) as `properties`. A `Metric.*` as `constants`.
- **What a reader placed (418).** 371 functions or plain consts, and 47 type aliases, which the form would make
  `models` but 19 of which are not shapes of data (groups B and C below).
- **The weak three.** `getters`, `converting` and `constructors` hold 161 of the 371 functions and consts read by hand
  (43.4%); research 10's blind sample put 35% of its hand-read cases between them. 39 of the hard cases below sit
  between two of the three (L, N, Q), and 34 more between one of them and a neighbour (I, K).

## How today's tags moved

Of the 1,029 records, 199 kept their value, 386 had none and got one, and 444 changed. The moves, largest first:
`rules` 169 went to `properties` (152), `getters` (13), `converting` (2), `constructors` and `predicates` (1 each);
`behavior` 89 went to `combinators` (42), `getters` (23), `predicates` (11), `formatting` (8), `converting` (3),
`constants` (2); the block words went to `models` (`events` 18, `commands` 16, `queries` 4, `aggregates` 4,
`decisions` 4, `projections` 3, `policies`, `sagas`, `streams`, `views` one each) and `rejections` to `errors` (29, one
to `constants`); `sometimes` 16, `invariants` 9 and `relations` 2 went to `properties`; of 162 `models`, 153 stayed, 5 went to
`constructors`, 3 to `services` and 1 to `converting`. Of the 386 untagged, 169 are `models` and 69 `getters`.

## The exports that were hard to place

Each group names every export in it, the value given and why it was hard.

**A. Block classes beyond the four the list names (24, `models`; 2, `services`).** The list puts `Domain.Event`,
`Command`, `Aggregate` and `Decision` under `models`. The package also declares `Query` (`ImportOutcomes`,
`ImportResultCounts`, `ImportReview`, `MyStepUnder`, `MySteps`, `TakeBackPreview`), `View` (`ImportStatus`),
`Projection` (`DraftRows`, `ImportBatches`, `ItemRows`), `Stream` (`ImportActs`), `Saga` (`CreateItems`,
`TakeBackItems`), `Policy` (`WriteOnConfirm`, `TakeBackItemsOnTakenBack`), `Api` (`CatalogApi`, `CatalogMemberApi`,
`CatalogServerApi`) and `Model` (`Catalog`). Each is a declaration whose work lives in its `…Live` layer, so each was
placed `models`. The hard part is `services`' test, "asked for with `yield*`": an aggregate and a saga are asked for
that way (`yield* Import` and `yield* CreateItems` in `WriteOnConfirmLive`), so the test claims them too.
`CurrentActor` (`Domain.RequestContext`) and `Session` (`RpcMiddleware.Service`) were placed `services`: both are
provided around a command and asked for.

**B. Type unions of services (5, `services`).** `CatalogModelPorts`, `CatalogHandled`, `CatalogHosted`,
`CatalogPorts` and `CatalogHandlerContext` are requirement sets: no one asks for the union, and it is not a shape of
data. The form says `models`; the role is the services it gathers.

**C. Type unions of refusals (14, `errors`).** `OpenImportRefusal`, `ConfirmRefused`, `TakeBackRefused`,
`ReopenRefused`, `RemoveRefused`, `ReviewRefusal`, `RowReviewRefusal` and the six commands' `Refusal`. Each can be an
Effect's error channel, so `errors` by the test; the form, a type alias, says `models`. A generator needs the members'
forms to decide it.

**D. Properties typed as plain predicates (10, `properties`).** `ARowBelongsToItsImportsOrganization`,
`AGroupBelongsToItsImportsOrganization` (registered as `Domain.Relation` in `Catalog.model.ts`),
`OutcomesAddUpToTheRows`, `NoMoreInForceThanRows`, `NothingStandsThatWasTakenBack`, `WhatIsInForceThenIsWhatWasKept`
(registered in `Import.aggregate.ts`) and `TheSizeOfByIsTrue`, `TheSizeOfStepIsTrue`, `TheSizeOfFlagsIsTrue`,
`TheSizeOfLabelIsTrue` (in `Row.aggregate.ts`). Their type is `(s) => boolean`, so `predicates`' test also fits and
the list's generator, which reads the type, cannot see them. Placed `properties` by hand: each is a statement the
proof checks over every state.

**E. Schemas that convert (6, `models`) and functions that return a schema (2, `converting`).** `MovesJson`,
`TakenBackJson`, `GroupPatches`, `ChoicesJson` (a `fromJsonString`), `OutcomeWord` and `PlanHistoryFromStored` (a
`decodeTo`) are codecs whose role is converting; the form decides `models`, and they were left there. `commandText`
and `optionalPart` are functions that build a codec: placed `converting`, since what they make reads and writes text
or a stored number.

**F. `decide` and `reply` (21 and 7).** The list names `decide` under `combinators`, yet its own test, "same model in
and out", fails: a `decide` takes a command and a state and answers events or a refusal. All 21 were placed
`combinators`, as the list says. Each `reply`, which reads a command's outcome from the recorded events, and
`replyToRow`, `replyToGroup`, was placed `getters`.

**G. An Effect in, an Effect out (4, `combinators`).** `answeredByRules`, `ownValue`, `stepDefect` and
`storageInBackground` wrap an Effect and change its success or error type. Not "the same model", but a combinator in
Effect's own sense.

**H. A check in Effect form that fails with a refusal (8, `predicates`).** `requireOwnedImport`,
`requireOpenImport`, `openImport`, `openSeenImport`, `requireRowOfImport`, `openReview`, `openRowReview`, and
`mayRead` (which answers a boolean). Each answers "may this go on", but as an Effect, not a `boolean`; `openImport`
and `mayRead` read a service, so `programs`' test fits too. Placed `predicates`, the role they play.

**I. A fixed case of a model (11, `constructors`).** `taken`, `notConfirmed`, `notThere`, `noItemsRead`,
`noStoredDecisions`, `emptyDrafts`, `emptyBatches`, `emptyCell`, `noUndo`, `noLevel`, `letGo`. Each is a value with no
input, so `constants`' test ("No input?") fits; each is also a case of a model, made once, which is what a
constructor gives. Placed `constructors`; before, 5 said `models`, one `constructors`, one `rules`, and 4 had no tag.

**J. A fixed sentence (10, `constants`).** `noKey`, `turnedOff`, `tooLarge`, `rulesRead`, `alreadyThere`,
`formerMember`, `NoImportThere`, `unreadReason`, `nothingToAsk`, `memoryUsedUpWords`. `formatting`'s definition
names "a sentence"; its test asks what a function returns. Placed `constants`: there is no input to format.

**K. Text for code against text for a person (17 `converting`, 6 `formatting`).** Every one of these crosses into
text, so `converting`'s test ("Crosses text, bytes or wire?") and `formatting`'s ("Returns a string for reading?")
both answer yes. Placed `converting` where code reads the text back: `planToken`, `seal`, `onItsMatching` (a stored
text compared later), `numberText`, `dateText` (the reader's cell text, which the review parses), `phrase`,
`contains`, `closeMatches`, `searchWords` (what the database compares), `outcomeWord` (a span's and a metric's word),
`categoryKey`, `categoryStem`, `canonicalTags`, `cellValue`, `inCapitals`, `wordsIn`, `canonical` (one value's
canonical spelling). Placed `formatting` where a person reads it: `notImportedCsv` (a file the person opens),
`costText`, `countText`, `totalText`, `columnLetter`, `describeRows`.

**L. A model worked out of another model (13 `getters`, 10 `constructors`).** `confirmPlan`, `confirmPicture`,
`makeContext`, `firstDecisions`, `review`, `digest`, `outOfForceWithoutFile`, `rowCame`, `fieldColumnsOf`,
`comparisonQuestions`, `overOfSave`, `ruleFor` and `fault` each return a model, and 11 of them a type their own file
declares; `makeContext` says "make" in its name. Each takes a value of another model and works its result out of it:
placed `getters`. `ofEachField`, `line`, `memoryConfirms`, `memoryDrafts`, `memoryUploads`, `handlersOf`, and
`usedUp`, `uncounted`, `writing`, `written` (a case made from its fields) take loose parts:
placed `constructors`. A test that asks "does it return a type this file declares?" would turn `standingOf` (a
literal) and `fault` into constructors; one that asks what it takes does not.

**M. Same type in and out, or a part read (6 `combinators`, 1 `getters`).** `takeBackCounts` (a list of counts to one
count), `withTakeBacks`, `shownDifferences`, `carryDecisions`, `rowsOf` and `asSuggester` give back the type they take:
`combinators`. `preferredOf` filters vendors to the preferred one: `getters`, a part read. `keepSome`, a generic
filter-map over any list, was placed `combinators`; it is about no model of the package.

**N. One in-memory model into another (5 `getters`, 1 `converting`).** `resultCountsOf` (stored result to the Result
step's counts), `rowOutcomeOf`, `writeOf`, `stageTable` and `reviewText` move a value between two shapes, so
"converting: between a model and another representation" reads as if it fits. None crosses text, bytes or a wire:
placed `getters`. `splitPartOf` reads a stored number as an `Option`: placed `converting`, as the stored form's
reading.

**O. A value that stands for a setting (6).** `itemsOfRow` (`= oneItemPerRow`, "one line to change"), `ruleFixes`,
`viewReader` and `suggester` (`AgentRun.make`), and `wholeNumber` (an `Intl.NumberFormat`) were placed `constants`.
`oneItemPerRow` and `noComparison`, function values of a declared function type, were placed by what they do:
`getters`.

**P. A function that returns a Layer (1, `layers`).** `catalogMemoryWith` builds the catalog's memory layer from
options. `layers` is a generated value ("Is its initializer `Layer.*`?"); this one was written by hand.

**Q. Ids and keys worked out of a record (5, `getters`).** `nameUuidOf`, `matchedLineId`, `batchLineId`, `skipKeyOf`
and `itemKeyOf` make a string a machine compares, so `converting`'s test can be read to fit. Placed `getters`: the id
is worked out of the record, not the record written as text.

## Findings

1. 1,029 records of 1,434 declarations; 405 twins. Of their 401 blocks, 275 were one of six fixed sentences ("`X` on
   the wire", "The decoded value of `X`", "The encoded side of `X`", …); the other 126 say the same in other words,
   some with a detail of the encoded side ("an absent version can be omitted").
2. The form decided 611 (59.4%); research 10 forecast 60.1% over the repository.
3. `models` is 36.5% of the records; with `properties` (17.4%) the two hold more than half.
4. The weak three hold 161 of 371 functions and consts read by hand (43.4%). The confusions that recurred were
   between `getters` and `constructors` (L, 23 exports), `getters` and `converting` (N and Q, 11), `converting` and
   `formatting` (K, 23), and `constructors` and `constants` (I, 11). Every case was settled by asking what the function takes and who reads its text, never
   by its name or the file that declares its result.
5. Three of the list's other tests need a word on this package, none a new value: `services`' `yield*` test claims
   aggregates and sagas (A); `combinators`' "same model in and out" fails on `decide`, which the list itself names
   there (F); `constants`' "No input?" claims fixed cases of a model (I).
6. The generator of step 7 has four cases the form alone does not decide: refusal unions (C, 14) and service unions
   (B, 5), which need the members' forms; properties typed as plain predicates (D, 10); and a function returning a
   Layer (P, 1).
7. No value had to be added or split.
