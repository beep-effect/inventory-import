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
`todo`, `doing` or `done`. Each pull request is one branch from `main`.

| # | Pull request | Steps | Status |
| --- | --- | --- | --- |
| 1 | The law and the words | The law (`Laws/Waits.check.ts`, on the pattern of `Scripts.check.ts`), its ledger `ledgers/waits.json` generated from the tree, and its exceptions list, empty. The standards: `engineering.md`, `schema-first.md` SF-7, `config-and-logs.md`, `building.md` "Tests", `laws.md`. The sentence in `goals/commands-only/SPEC.md`. TC-22 and TC-23, which need no source change. The ledger it starts with: 33 test and fixture files with 153 places, and 6 source files with 10 reads of `DateTime.nowUnsafe`. | done |
| 2 | The client on TestClock | Source first: TC-25 with TC-28 (their two times are compared), TC-26. Then TC-4, TC-5, TC-6, TC-7, TC-9, TC-31. In `Model.atoms.test.ts`, `until` (`:157-160`, a poll every 10 ms for up to 5 s on a `Schedule`) and `withJumps` (`:166-170`, vi's fake timers with `shouldAdvanceTime`) move too: the law sees neither, so its count for the file can reach 0 while they still wait in real time. | done |
| 3 | The catalog's screens on TestClock | TC-10 first. Source: TC-27, TC-29, TC-30. Then TC-11, TC-12, TC-13, and the new test TC-16. | done [rows](history/2026-11-29-catalog-screens-on-testclock.md) |
| 4 | The app and the rest, and the retries out | TC-1, TC-2, TC-3, TC-8, TC-14, TC-15 and the new tests TC-17 to TC-21. D-14 moves the year in `Dates.ts` onto the caller's clock; `Dates.test.ts` passes it fixed times, with no fake `Date`. `PrSession.test.ts` waits for the stand-in to announce it has started, then advances `TestClock` once. `OutcomeRows.property.test.ts` measures processor time. The waits ledger empties, the exception list stays empty, and fast tests run once. | done [rows](history/2026-11-30-the-app-and-the-rest.md) |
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

## The law's exceptions

Benjamin [chose no exception](../../explorations/effect-test-services/decisions/2026-11-30-the-law-ends-with-no-exception.md).
`PrSession.test.ts` waits for the stand-in's file event, then moves `TestClock` to one millisecond before the
budget, where detection still waits, and over it. The exceptions list stays
empty.

### Waits and clocks the law does not read

- `packages/tooling/tool/cli/test/Vitest.test.ts` waits for the real child process to write its ready file after it
  prints. An eight-second live guard bounds the file watch. The test then advances `TestClock` to the run's limit
  and checks that the process and its descendant ended.
- `libraryClockFaked` in `packages/client/test/TestWorld.fixture.ts` fakes the clock for Effect's atom registry
  idle sweep and `Atom.swr` freshness, which use platform timers or `Date.now()`.
- `packages/foundation/ui-system/ui/test/TableSearch.test.ts` fakes the platform timer behind `Atom.debounce`
  for the typing pause.
- `packages/foundation/ui-system/ui/test/TableAddress.test.ts` fakes the vendored table's timer for deferred
  writes to the address.
- `packages/catalog/web/test/ItemsTableAddress.test.ts` fakes the same vendored timer through the Items table.
- `apps/model/test/SignIn.test.ts` fakes the `Date` that Better Auth reads to decide when to renew a session.
- `packages/catalog/domain/test/ImportReview.api.test.ts` fakes the platform timer Alchemy polls with, which runs
  on Effect's default clock outside the test's `TestClock` (it came from main while the last step was open).

### Two tests that faked `Date` for a clock read of ours, moved

Found by the last step's reviewer; the law does not read them, and they were not library clocks.

- `apps/inventory/test/web/uploadProgress.test.ts` holds the time the Upload step saves its progress at between two
  reads of the app's own clock (the wall clock: the test builds the app's runtime whole), and the rest of the text
  exactly.
- `packages/catalog/web/test/Notices/StoredNotices.test.ts` is on `TestClock` through `registryOnTestClock`.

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

## Closing note

Done on 2026-11-30, in seven pull requests: 239, 304, 366, 363 with 378 (pull request 4 in two parts), 270 and 299.

What changed: no test waits in real time and no source reads the wall clock, held by `waits:check` with no ledger
and no exception; the retries (`realTime`, `vitest.retries.ts`) are gone, so a fast test runs once; printed output is
tested at its seams through `TestConsole`; each codec the inventory named has a `TestSchema` test. The forced full
check was green three times in a row on the head that merged, 169 of 169 tasks each time.

What was learned:

- A changed-files check does not run the tests of a package that only uses the changed one. Pull request 366 moved
  the Upload step's saved time onto the catalog's bound runtime and broke an app test it never ran; another
  session's pull request 370 fixed it. A source change in a package the app composes needs the app's tests run too.
- A library that reads the wall clock (the atom registry's idle sweep, `Atom.swr`, `Atom.debounce`, a vendored
  timer, Better Auth, Alchemy's polling) cannot be put on `TestClock`; vi's fake timers without `shouldAdvanceTime`
  stand in for it, each use saying which library in a comment.
- A test that must see a real process start waits on a signal from it (a file it writes, watched), then moves the
  test's clock; it never sleeps to give the process time.
- Seen on screen on 2026-11-30 (main at `0f29a013`, plain Vite, a fresh database, both sample files imported at
  9:00 PM Central): the six date labels pull request 378 moved read the local time. The Result step reads "Dana
  Whitfield · Nov 30, 2026, 9:02 PM"; Activity's events, its decisions and the imports read "Nov 30, 9:02 PM"; the
  Upload step's open-import card reads "Dana Whitfield · Nov 30, 9:01 PM"; the Items table's Added cell reads
  "Nov 30 · Dana Whitfield". Not seen: a label across a year's end (no stored row was edited to reach one;
  `Dates.test.ts` holds it), and the take-back dialog's "changed" lines, which need a changed record.
- After the close-out the spec's forced full check was run again on main at `423fe535`: seven runs, the last three
  green in a row (170 of 170). Two failed under load: one on worker processes ended by a signal, one on
  `Stack.slow.test.ts`'s 75-second bound, which is
  [left to its owner](../../explorations/effect-test-services/decisions/2026-11-30-the-stack-tests-75-second-bound-is-left-to-its-owner.md).
