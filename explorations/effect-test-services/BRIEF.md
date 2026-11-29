---
type: Brief
title: Brief
description: Six pull requests that put every timed test on TestClock behind a law with a shrinking ledger, test printed output at its seams through TestConsole, and give the codecs that lack one a TestSchema test.
---

# Brief

## Problem

Three things the standards ask for are not held, and Effect ships the tool for each.

- **Time.** `docs/standards/engineering.md` says anything timed is tested on `TestClock`, never with a real wait, and
  says itself that 28 test files break it. The count is now 31, and 4 files use vi's fake timers, 2 of them among
  the 31
  ([research 02](research/02-testclock-inventory.md)). A wait that runs long on a busy machine fails a test of code
  that is right, so four test runs try a failed test again (`realTime` in `vitest.shared.ts`), which Benjamin's
  2026-11-22 decision keeps only "until TestClock". No check refuses a new real wait.
- **Output.** Of 76 commands with a handler, 4 have a test that reads what they print. `emit`, which 61 of them print
  through, has no test, nor has the `run=` line CI reads with `tail -n 1`
  ([research 03](research/03-testconsole-inventory.md)). The app's logs print unread to the real console in server
  tests, so "a log names who acted and what failed, never what is secret" is checked by eye.
- **Codecs.** `ItemRow`, the stored row every item is read from, has no encode, refusal or round-trip test, and
  `ItemInsert` has no decode test. `UnitCost`'s refusals are checked as true or false only
  ([research 04](research/04-testschema-inventory.md)).

## Appetite

Six pull requests, about a day each; the catalog screens' one (pull request 3) may take two. A pull request that
runs past two days is reported, and the rest waits. The scope is decided ("all of clock; gaps and gains elsewhere"):
every TestClock row, every missing TestConsole and TestSchema test, and a rewrite only where it gains something.
The brief was corrected after signing, the same day, by a re-check of the inventories against the code (the two
decisions "the law has named exceptions" and "three commands left out of the seams").

## Sketch

**Pull request 1: the law and the words.**

1. A law in `bun run check` refuses `Effect.sleep` and `setTimeout` in a test and `DateTime.nowUnsafe` in source.
   The files that break it today go in a ledger that only shrinks. vi's fake timers are not refused. The law has a
   list of named exceptions, empty at first.
2. The standards say what was decided: `engineering.md` (TestClock, vi's fake timers only where a library
   reads the real clock, the new count), `building.md` "Tests" (output through `TestConsole`, a codec through `TestSchema`),
   `schema-first.md` SF-7 (both forms accepted; the Effect forms and `verifyGeneration` for new tests; exact refusal
   words only where the words are ours), `config-and-logs.md` (its log check becomes a test), `laws.md`.
3. `goals/commands-only/SPEC.md` gains its sentence: a ported command keeps its output proof as a `TestConsole` test.
4. The first rows, which need no source change: TC-22 and TC-23, the release notes' date and `decisions move`'s
   date, each set with `TestClock.setTime` and read exactly.

**Pull request 2: the client on TestClock.** The source moves first: `Api.atoms.ts` reads `Clock` in place of
`DateTime.nowUnsafe` (TC-25) together with `lastAnswered` in `ReviewDraft.atoms.ts` (TC-28), since the two times are
compared with each other, and `later` and `keepFor` run on the runtime they are given, not the default one
(TC-26). Then the tests: TC-4, TC-5, TC-6, TC-7 and TC-9 (`Seed.atoms.test.ts` and its 53 sleeps among them), and TC-31, the memory
host given the test's time.

**Pull request 3: the catalog's screens on TestClock.** `registryFor` hands the test's clock to its three runtimes
(TC-10), which unblocks 15 test files (TC-11, TC-13). The source reads move (TC-27, TC-29, TC-30). TC-12 follows them. The
upload's retry of its three staging requests gets its first test (TC-16).

**Pull request 4: the app and the rest, and the retries come out.** TC-1 (ten real seconds in every fast run), TC-2,
TC-3, TC-14, TC-15, and the missing tests TC-17 to TC-23. `OutcomeRows.property.test.ts` holds its budget in
processor time. The two date helpers of `packages/ui/src/Dates.ts` take the time from their caller. The places a
library reads the real clock, or where the wait is the point, are listed for Benjamin as the law's exceptions, each
with its reason: `Freshness.atoms.test.ts` (TC-8, `Atom.swr`), the idle sweep's tests, `PrSession.test.ts`,
`Retries.slow.test.ts` and the rest the law still names. The ledger is then empty, so `realTime` and its reporter are deleted from `vitest.shared.ts` and the four
configs. TC-24 (the reasoner's five-minute stop) comes with its port in `commands-only`.

**Pull request 5: printed output at the seams.** `printedSince` moves from `SchemaIdiomsCommand.test.ts` to
`test/support/`. A `TestConsole` test each for `emit` (TO-3), `check affects` and its `run=` line (TO-4),
`laws scripts-hook` (TO-5), `check run`'s failures (TO-6), `infra` (TO-11), the root command (TO-12) and
`bin.main.ts`'s closing sentence (TO-13). The two hand-made log sinks read `TestConsole` (TO-1, TO-2). `TestFetch`
hands the app the test's `Console` (TO-15), and the log tests TO-7 to TO-10 are written. `SayError.test.ts`
spies on `console.log` and asserts "once" (TO-14).

**Pull request 6: the codecs.** A `TestSchema` test for each codec that lacks one, the stored item first (TS-30,
TS-31, then TS-32 to TS-35; `ItemQueryParams`, TS-33, loses an explicit `undefined` and so gets cases, not the round
trip). The annotations that let four schemas be generated or round-tripped (TS-37 to TS-40). The rewrites that
gain something: the hand-written round trips become `verifyRoundTripEffect` (TS-2, TS-8, TS-9, TS-10, TS-12, TS-13,
TS-20 with a fixed delimiter, TS-28), `UnitCost`'s refusals become failures named per input (TS-1), and our own
refusal words are asserted (TS-7, TS-23).

## Rabbit holes

- The registry's idle sweep, `Atom.debounce` and `Atom.swr`'s freshness read the real clock inside Effect. Nothing
  here patches Effect; the tests that cross them use vi's fake timers, scoped to those tests, and are named in the
  law's exceptions.
- A test that sleeps in its own fiber under `TestClock` hangs. The pattern is fork, adjust, join.
- `TestConsole` flattens lines, shares them across an `it.layer` block, and puts `Effect.logError` in `logLines`.
  `printedSince` exists for the second.
- `TestSchema`'s plain forms return promises, which `promises:check` refuses: only the Effect forms and
  `verifyGeneration` are used. `succeedEffect` compares with `deepStrictEqual`, so "12.50" and 12.5 differ as
  `BigDecimal`s; the round trip uses the schema's equivalence and has no such trouble.
- A codec that lower-cases is lossy on purpose and gets `decoding` and `encoding` cases, never the round trip.
- All three modules are marked unstable upstream. A test here holds our behaviour, so an upgrade that reshapes one
  is an edit to tests, found by the type-check.
- Other sessions move files in `packages/client` and `packages/catalog/web`. Each pull request starts from `main`
  as it then is, and the ledger is regenerated, never merged by hand.

## No-gos

- A test for each of the 75 leaf commands, or a console test of `check changed`, `decisions list` and `pr`.
- Moving the 30 "generates only valid values" files or deleting `generatesOnlyValid` (TS-29).
- Asserting Effect's own refusal wording.
- Changing `sayError`'s callers.
- The reading of a cell into money, a count, a date or a key: those are functions, and their laws stay `it.prop`.
- The 34 vendored test files.
- The tests of the commands `commands-only` ports (TO-16, TO-17): built there, with each port.
- Any change a person sees on screen.

## Map

Goal `test-services`. Its first slice is pull request 1. Later, when Effect moves the registry's sweep onto `Clock`:
the last vi fake timers go.

| Part | Existing code or NET-NEW |
| --- | --- |
| The law, its ledger and its exceptions | NET-NEW `packages/tooling/tool/cli/src/commands/Laws/Waits.check.ts` and `ledgers/waits.json`, on the pattern of `Scripts.check.ts`, `ledgers/scripts.json` and `scriptsExceptions` |
| The standards | `docs/standards/engineering.md`, `schema-first.md`, `config-and-logs.md`; `docs/building.md`; `docs/laws.md` |
| The client's clock | `packages/client/src/Api.atoms.ts`; the pattern is `packages/client/test/Connection.atoms.test.ts:54-69` |
| The screens' clock | `packages/catalog/web/test/support/catalog.ts` (`registryFor`); `Draft.atoms.ts`, `ReviewDraft.atoms.ts`, `Notices.atoms.ts`; `packages/review/src/SavedProgress.hook.ts` |
| Library time | `packages/catalog/web/test/SessionAsked.test.ts:62-69` (vi's fake timers); `packages/client/test/Freshness.atoms.test.ts` |
| The retries removed | `vitest.shared.ts` (`realTime`), `vitest.retries.ts`, four `vitest.config.ts` |
| Output helpers | `packages/tooling/tool/cli/test/SchemaIdiomsCommand.test.ts:33`, `:38` (`consoleMark`, `printedSince`), `test/support/tree.ts` |
| Command seams | `Report.schema.ts` (`emit`), `CheckAffects.command.ts`, `CheckRunner.task.ts`, `Infra.command.ts`, `Root.command.ts`, `bin.main.ts` |
| Server logs | `apps/inventory/test/server/support/app.ts` (`TestFetch`), `Observability.test.ts` |
| Codec tests | NET-NEW tests beside `packages/catalog/host/src/internal/itemRow.ts` and `importRows.ts`; `effect/testing/TestSchema` |
| Generation annotations | `ImportStore.port.ts`, `Decision.payload.ts`, `SavedProgress.schema.ts`, `internal/protocol.ts` |
