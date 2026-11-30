---
type: Plan
title: "Test services, plan"
description: The six pull requests of the test-services goal, the inventory rows each takes, and their status.
from: explorations/effect-test-services
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the
[brief](../../explorations/effect-test-services/BRIEF.md) holds the sketch. Row ids (TC, TO, TS) are those of
research [02](../../explorations/effect-test-services/research/02-testclock-inventory.md),
[03](../../explorations/effect-test-services/research/03-testconsole-inventory.md) and
[04](../../explorations/effect-test-services/research/04-testschema-inventory.md), swept against `main` at
`0729900d`: read a row there before building it, and check its file and line against `main` as it now is. Status is
`todo`, `doing` or `done`. One step is Benjamin's: the law's exceptions, in pull request 4. Each pull request is one
branch from `main`.

| # | Pull request | Steps | Status |
| --- | --- | --- | --- |
| 1 | The law and the words | The law (`Laws/Waits.check.ts`, on the pattern of `Scripts.check.ts`), its ledger `ledgers/waits.json` generated from the tree, and its exceptions list, empty. The standards: `engineering.md`, `schema-first.md` SF-7, `config-and-logs.md`, `building.md` "Tests", `laws.md`. The sentence in `goals/commands-only/SPEC.md`. TC-22 and TC-23, which need no source change. The ledger it starts with: 33 test and fixture files with 153 places, and 6 source files with 10 reads of `DateTime.nowUnsafe`. | done |
| 2 | The client on TestClock | Source first: TC-25 with TC-28 (their two times are compared), TC-26. Then TC-4, TC-5, TC-6, TC-7, TC-9, TC-31. In `Model.atoms.test.ts`, `until` (`:157-160`, a poll every 10 ms for up to 5 s on a `Schedule`) and `withJumps` (`:166-170`, vi's fake timers with `shouldAdvanceTime`) move too: the law sees neither, so its count for the file can reach 0 while they still wait in real time. | done |
| 3 | The catalog's screens on TestClock | TC-10 first. Source: TC-27, TC-29, TC-30. Then TC-11, TC-12, TC-13, and the new test TC-16. | doing [rows](history/2026-11-29-catalog-screens-on-testclock.md) |
| 4 | The app and the rest; the retries out | TC-1, TC-2, TC-3, TC-14, TC-15; the new tests TC-17 to TC-21; `packages/foundation/ui-system/ui/src/Dates.ts:35`, its one read of `DateTime.nowUnsafe` now (D-14 named two, at `:32` and `:47`; now class C), with `packages/foundation/ui-system/ui/test/Dates.test.ts:20`, whose vi fake `Date` stands in for that read of ours, no library's, and moves to `TestClock` with it; a comment naming the library in `packages/foundation/ui-system/ui/test/TableSearch.test.ts:10` and `packages/foundation/ui-system/ui/test/TableAddress.test.ts:49`, `:136` (below); `OutcomeRows.property.test.ts:421` in processor time. **Benjamin's:** the list of exceptions, each with its reason (below). Then the ledger empty; `realTime` and `vitest.retries.ts` deleted. | todo |
| 5 | Printed output at the seams | `consoleMark` and `printedSince` to `test/support/`. TO-3, TO-4, TO-5, TO-6, TO-11, TO-12, TO-13. TO-1, TO-2. TO-15. TO-7 to TO-10. TO-14. | done |
| 6 | The codecs | TS-30, TS-31, then TS-32 to TS-35 (TS-33 by cases, not the round trip; TS-34 is one case, the half-millionth tie). TS-37 to TS-40. The round trips TS-2, TS-8, TS-9, TS-10, TS-12, TS-13, TS-20 (fixed delimiter), TS-28. TS-1: each refused text a failure named per input. Our own words: TS-7, TS-23. Row by row [below](#pull-request-6-row-by-row). | done |

Pull request 2 needs 1 merged (the ledger). 3 needs 2 (TC-28 moves with TC-25). 4 needs 2 and 3 (the ledger empties
there). 5 and 6 need only 1, for the standards, and may run beside the others.

## Pull request 5, row by row

Built on branch `test-services/5-output`; each row checked against the code as it is on `main` after `7d13f0d4`.
`test/server/support/app.ts` is `main`'s as of `f9cc7787` (the `dual` form of `handlersOn`), with this pull request's
additions on it; the branch still needs `main` merged, and that merge takes this branch's side of that file.

- The helpers: `consoleLines`, `consoleMark`, `linesSince` and `printedSince` in
  `packages/tooling/tool/cli/test/support/console.ts`, used by `SchemaIdiomsCommand.test.ts`,
  `EffectIdiomsCommand.test.ts` and the seams below. Done.
- TO-3 `emit`: `test/Report.test.ts`, the two streams in order, `CheckFailed`, the count. Done.
- TO-4 `check affects`: already held on `main` (`CheckAffects.test.ts`, "check affects through the root command":
  `run=true` and `run=false` as the last line, the changed file named). Skipped, no second test.
- TO-5 `laws scripts-hook`: `scriptsHookMain` over a `Stdio` stand-in, in `test/Scripts.test.ts`. Done.
- TO-6 `check run`: `main` already read the fresh failure and the missing record from `errorLines`; the second test
  now holds the exact lines (the heading, then the `NoRun` sentence, nothing on standard output). Done.
- TO-11 `infra`: `test/Infra.test.ts`, setup and export stopping before the first tool. Done.
- TO-12 the root command: `test/Root.test.ts`, `--help` names the 19 mounted names; `laws --nope` names the flag on
  standard error. Done.
- TO-13 `bin.main.ts`: `main` now ends through `sayEnding` (`src/Ending.rules.ts`), which `Ending.test.ts` already
  read through `TestConsole` for a defect; a test of a `RepoError`'s one sentence on standard error was added there.
  The entry's own wiring (`Effect.tapCause(sayEnding)` with `runMain({ disableErrorReporting: true })`) runs on
  import, so it is held by starting the binary: `bun src/bin.main.ts check run` prints exactly its one sentence on
  standard error, nothing on standard output, and exits 1. Shown to fail by dropping each half once (no sentence;
  the sentence twice). No extraction was needed, and `src/Cli.task.ts` with its test is deleted. Done.
- TO-1, TO-2: the two hand-made sinks are gone; both tests read `Logger.consoleStructured`'s objects from
  `TestConsole`, so the level and the annotations stay data and nothing asserted was given up. Done.
- TO-15: `TestFetch` hands the app the console of the test that builds it (`test/server/support/app.ts`). Done.
- TO-7 to TO-10: `AddressLimit.test.ts` (a count that fails), `Security.test.ts` (`logRefused`, and a refused write
  over HTTP that holds no secret), `ModelGateway.test.ts` (`usageMember` over an unreachable binding),
  `Observability.test.ts` (one cause with two reasons written on one line, which fails without `logReporter`'s own
  set; `LOG_LEVEL=Warn`; the development default; a dying request whose cause is written once), and
  `RefusalLines.test.ts`, which now reads the app's lines through `TestFetch` and holds that a viewer's refused write
  names the actor and that none of the lines the request wrote holds its cookie, token or body. The log was broken
  once each way, and the tests failed: `actor.id` dropped from the test identity's annotations (`RefusalLines`, both
  cases); the cookie added to them (`RefusalLines`); the cookie logged on a line of its own (`RefusalLines`, which
  read only the refusal's line before); the cookie added to the cross-site refusal (`Security.test.ts`). The server
  tests act through the test identity (`HeaderIdentity`), so a break of the real `SessionIdentity`'s annotations is
  not caught by them. Done.
- TO-14: `SayError.test.ts` spies on `console.log` only and asserts one call for one failure said three times. Done.

## Pull request 6, row by row

Each new test was seen to fail once, with its expectation or its codec broken, before it was left passing.

- TS-30 `ItemRow`, done: the captured row decoded to the value it holds and encoded back to the same columns, a
  generated round trip, and five refusals, each its own test (`packages/catalog/host/test/Rows.test.ts`). A decoded
  value is compared by the codec's own equivalence, so a cost by its value (here, in TS-31 and in TS-1), never by
  the normal form a `BigDecimal` keeps inside it.
- TS-31 `ItemInsert`, done: encoded with the key of its SKU, decoded without it whatever key was written, and a
  generated round trip (`packages/catalog/host/test/ItemRows.property.test.ts`).
- TS-32 `ItemFacets`, done: one wire value decoded and encoded, and a generated round trip
  (`ItemFacets.property.test.ts`).
- TS-33 `ItemQueryParams`, done by cases: decoded, with and without a search, encoded, a filter with no `filterId`
  written without one, and eight refusals, each its own test (`CatalogContract.test.ts`). No round trip, as the row
  says.
- TS-34 `ProviderCostUsd`, done: the half-millionth tie reads as one millionth (`OpenRouterSchemas.property.test.ts`).
- TS-35 the three keys, done: eight refusals and four keys read as themselves (`CatalogContract.test.ts`).
- TS-37, done: `StoredFile.size` draws its generated sizes as safe integers, an annotation only (what it accepts is
  `ByteSizeFromNumber`'s, on every side); the filtered generator is gone (`ReviewDecision.property.test.ts`).
- TS-38, done: `ConfirmWrite` decodes to a declaration whose generator gives each created row an id; the tests draw
  a write whole (`Confirm.test.ts`).
- TS-39, done: `RowDecision` decodes to a declaration whose generator draws the undone fields from those not
  accepted; `SaveRequest` round-trips at the defaults and no test raises `maxDiscards`
  (`Decision.property.test.ts`).
- TS-40, done: `ReadRequest`'s file has a generator built from a name and a text, and the request is pinned on the
  wire (a null sheet the first time, the sheet's name once chosen) and read back after a structured clone
  (`ChunkCrossing.test.ts`).

The source schemas these rows change, each for what it generates, none for what it accepts. Each was checked by
sending it what it refused before and comparing the words (`SchemaIssue.defaultFormatter`, or the error's text):

- `StoredFile.size` (`packages/review/src/SavedProgress.schema.ts`): `ByteSizeFromNumber` with a `toCodecArbitrary`
  on its `ByteSize`. `make`, `S.is`, encoding and decoding accept and refuse as before. Covered by the round trip
  "saved progress through its JSON text" (`packages/review/test/ReviewDecision.property.test.ts`), which fails
  without it.
- `ConfirmWrite` (`packages/catalog/domain/src/Import/values/ConfirmWrite.value.ts`): its fields, then a declaration
  of them that carries the generator, then the same check as before, "One id for each row the plan creates", in the
  same words, on `make` and on decoding. One change a caller can see: `ConfirmWrite.fields` is gone, as it is no
  longer a struct; only `Confirm.test.ts` read it. Covered by `packages/catalog/domain/test/Confirm.test.ts`.
- `RowDecision` (`packages/catalog/contract/src/Import/values/RowDecision.value.ts`): its decoded side is a declaration
  over its parts that decodes with the parts' own schema and compares as they do. A refused decision gives the same
  words, at the same place, decoded or encoded. Covered by `packages/catalog/contract/test/Decision.property.test.ts`.
- `ReadRequest.file` (`packages/catalog/web/src/internal/protocol.ts`): `S.instanceOf(File)` with a
  `toCodecArbitrary`; a file that is not one is refused in the same words. Covered by
  `packages/catalog/web/test/ChunkCrossing.test.ts`.
- TS-2, TS-8, TS-9, TS-10, TS-12, TS-13 (both copies), TS-20 (a fixed delimiter), TS-28, done: each hand-written
  round trip is `verifyRoundTripEffect`; TS-12 keeps its check of the flags written again, TS-9 its endpoints and
  refusals, TS-20 its one-table test of the default codec.
- TS-1, done: four costs decoded and encoded, a generated round trip, and six refusals, each its own test
  (`packages/catalog/web/test/ReviewRules.test.ts`). `Cost`'s own words are not asserted: no input reaches them
  through `UnitCost` (a text is refused by its pattern first, and a decimal that is no cost is refused on encode as
  "Expected UnitCost").
- TS-7, done: two refusals in our own words, on the number of pieces, and a generated round trip
  (`Staged.property.test.ts`).
- TS-23, done: six refusals in our own words (`BetterAuth.config.property.test.ts`).

## The law's exceptions (pull request 4, Benjamin's)

The law refuses places no row moves, because a library reads the real clock there or the wait is the point. Known
on `main` at `0729900d`; the list is taken again from the law's own output before it is put to him:

- `packages/client/test/Freshness.atoms.test.ts:48` (TC-8): `Atom.swr`'s freshness reads `Date.now()`.
- Any test that crosses the registry's idle sweep. (`packages/catalog/web/test/SessionAsked.test.ts:161` moved in
  pull request 3, onto vi's fake timers; so did `ItemEditor.test.ts`'s `afterIdle` and `DraftRegion.test.ts`'s 300 ms.)
- `packages/tooling/tool/cli/test/PrSession.test.ts:51`: a live wait beside a `TestClock` adjust, on purpose.
- `packages/review/test/SavedProgress.test.ts:60`, `Retries.slow.test.ts:38`, `ReviewRegion.atoms.test.ts:646`: each
  read first; moved if it can be. (`packages/client/test/Counting.fixture.ts:159` moved in pull request 2.)
- (`TableAssistant.screen.tsx:349`, a `DateTime.nowUnsafe` read in a screen, moved in pull request 3.)
- vi's fake timers stay in `ItemsTableAddress.test.ts` (the vendored one-timer) and `apps/model/test/SignIn.test.ts`
  (Better Auth's `Date`); the law does not refuse them, and each says why in a comment.
- vi's fake timers in `packages/client/test/TestWorld.fixture.ts:129` (`libraryClockFaked`, added in pull request 2),
  faking `setTimeout`, `clearTimeout` and `Date` for the registry's idle sweep (`effect/reactivity/AtomRegistry.ts:681`,
  `:688`) and `Atom.swr`'s freshness (`effect/reactivity/Atom.ts:2532`, against `AsyncResult.ts:279`). The tests that
  use it: `Model.atoms.test.ts:356` (`lookingAt`, six tests) and `:688`; `Seed.atoms.test.ts:123` (`Atom.swr` and the
  sweep), `:311`, `:356`, `:433`; `SignOut.atoms.test.ts:60` (both tests); `Optimistic.atoms.test.ts:210`. The law does
  not refuse them and the comment says why; no real wait is left in these files, so pull request 2 found no candidate
  exception. With it, `Freshness.atoms.test.ts:48` (TC-8) may move too, as `Atom.swr` follows vi's `Date`.
- vi's fake timers in two tests no row names, which no comment yet explains: `packages/foundation/ui-system/ui/test/TableSearch.test.ts:10`
  fakes the `setTimeout` of `Atom.debounce` (the search box's 300 ms typing pause,
  `packages/foundation/ui-system/ui/src/internal/TableSearch.atoms.ts:171`), and `packages/foundation/ui-system/ui/test/TableAddress.test.ts:49`, `:136` fake
  the `setTimeout` of the vendored one-timer (`packages/foundation/ui-system/ui/src/components/data-table/data-table-state.ts:198`, the
  typed filter's wait). Each gets its comment, and stays if Benjamin agrees.
- Not exceptions, but on vi's fake timers too: `packages/foundation/ui-system/ui/test/Dates.test.ts:20` fakes `Date` for our own read
  (`packages/foundation/ui-system/ui/src/Dates.ts:35`), and moves with it in this pull request. (`Model.atoms.test.ts`'s
  `withJumps`, TC-5, moved in pull request 2.)

When the other steps of pull request 4 are done, the agent asks Benjamin once, with this list as it then is, and
records his answer as a decision. Until then the step is his, and the goal stops there.

## What the law does not see

The forms `waits:check` passes as no place (`Bun.sleep`, `Effect.delay`, a wait a `Schedule` drives, `setInterval`,
a timer under another name, `Date.now()` in source and the rest) are listed, exactly, in the header of
`packages/tooling/tool/cli/src/commands/Laws/internal/waitsCode.ts`.

## Left to other goals

- TC-24, TO-16, TO-17: with their ports in `goals/commands-only`.
- TS-36: already tested through `StagePlan.rules`; the re-check moved it out of the inventory.
- TS-3 to TS-6, TS-11, TS-14 to TS-19, TS-21, TS-22, TS-24 to TS-27, TS-29: when the test is next touched.

## Blocker

None.
