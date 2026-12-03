---
type: Goal
title: "Test services"
description: Every timed test on TestClock behind a law whose ledger reaches zero, printed output tested at its seams through TestConsole, and a TestSchema test for each codec that lacks one, in six pull requests.
status: done
from: explorations/effect-test-services
---

# Test services

Effect ships a test clock, a test console and schema assertions, and `it.effect` already provides the first two to
every test. This goal uses them where the [inventories](../../explorations/effect-test-services/README.md) found a
place: 31 for `TestClock`, 17 for `TestConsole`, 39 for `TestSchema`. The
[brief](../../explorations/effect-test-services/BRIEF.md) holds the sketch and the rabbit holes;
[research 01](../../explorations/effect-test-services/research/01-the-three-modules.md) says what each module does
and where it is the wrong tool. [PLAN.md](PLAN.md) has the steps.

## Objective

1. No test waits in real time. A law in `bun run check` refuses `Effect.sleep` and `setTimeout` in a test and
   `DateTime.nowUnsafe` in source. Its ledger and its list of exceptions are empty.
2. Fast tests run once. A failure ends the test on its first try.
3. What a command prints is tested at its seams: `emit`, `check run`, `check affects` (its `run=` last line),
   `laws scripts-hook`, `infra`, the root command, and `bin.main.ts`'s closing sentence.
4. Server tests read the app's logs through `TestConsole`, and a test holds that a refused request's log names who
   acted and what failed and holds no secret.
5. Each codec the census found without one has the `TestSchema` test its row names (a round trip where the codec
   is not lossy on purpose; `decoding` and `encoding` cases where it is), the stored item first.

## Non-goals

- A test for each of the 75 leaf commands, or a console test of `check changed`, `decisions list` and `pr`.
- Moving the 30 "generates only valid values" files, or deleting `generatesOnlyValid`.
- Asserting Effect's own refusal wording.
- Changing `sayError`'s callers.
- The functions that read a cell into money, a count, a date or a key: their laws stay `it.prop`.
- The 34 vendored test files.
- The tests of the commands `commands-only` ports: built there, with each port.
- Any change a person sees on screen.

## Constraints

- The law lands first, with today's places in its ledger. A ledger line is removed only in the commit that fixes
  its file; no line is ever added.
- `TestClock` wherever our code reads `Clock`. vi's fake timers only where a library reads the real clock (the atom
  registry's idle sweep, `Atom.swr`, `Atom.debounce`, the vendored one-timer, Better Auth), scoped to that test.
  Nothing patches Effect.
- Benjamin chose an empty exceptions list. The waits the law does not read are listed in [PLAN.md](PLAN.md#the-laws-exceptions).
- Only `TestSchema`'s Effect forms and `verifyGeneration` are used (`promises:check`). A codec that is lossy on
  purpose gets `decoding` and `encoding` cases, never the round trip.
- A refusal's exact words are asserted only where the words are this repository's own.
- A source change made so a test can reach the clock changes nothing the person sees, and is said in its pull
  request's body with the test that now covers it.
- Each pull request starts from `main` as it then is; the ledger is regenerated, never merged by hand.

## Acceptance

- [x] `bun run check` fails on a new `Effect.sleep` in a test and on a new `DateTime.nowUnsafe` in source, each
      shown by adding one and reading the sentence it prints.
- [x] The law's ledger is empty: `packages/tooling/tool/cli/ledgers/waits.json` holds `{}`, or the file is gone.
- [x] The law names no exceptions ([decision](../../explorations/effect-test-services/decisions/2026-11-30-the-law-ends-with-no-exception.md)).
- [x] The test configurations specify no retries, and
      `VITEST_MAX_WORKERS=1 taskset -c 0-3 bun run check:full -- --force --continue --concurrency=2` is green three
      times in a row (the recipe of `docs/standards/engineering.md`).
      Made on `22650aea`, the head that merged as pull request 378: 169 of 169 tasks each time, 2026-11-30.
- [x] `rg "vi\.useFakeTimers" apps packages` names only tests where a library reads the real clock, each saying
      which in a comment.
- [x] `Telemetry.test.ts`'s silent-collector test no longer takes ten seconds (its duration in the run's report).
- [x] `emit`, `check affects` (the `run=` last line), `check run`'s failures, `laws scripts-hook`, `infra`, the root
      command and `bin.main.ts` each have a test that reads `TestConsole`: `bun run test` in
      `packages/tooling/tool/cli`.
- [x] A server test fails when a refused request's log leaves out who acted, and when it holds a secret (each shown
      by breaking the log once).
- [x] `SayError.test.ts` has no `console.error` spy. Its "once" moved: `sayError` no longer logs by itself since
      pull request 265, and `Reference.test.ts` holds that a failure is handed over once.
- [x] `ItemRow`, `ItemInsert`, `ItemFacets`, `ItemQueryParams`, `ProviderCostUsd` and the three keys each have a
      `TestSchema` test; no test of the four schemas of class C raises `maxDiscards` or filters its generated values.
- [x] `UnitCost`'s refused texts are each a failure named per input, and the rows TS-2, TS-7, TS-8, TS-9, TS-10,
      TS-12, TS-13, TS-20, TS-23 and TS-28 run on `TestSchema`'s Effect forms: `bun run test` in each package.
- [x] `docs/standards/engineering.md`, `schema-first.md`, `config-and-logs.md`, `docs/building.md` and
      `docs/laws.md` say what was decided, and `engineering.md` no longer says "Not held today".
- [x] `goals/commands-only/SPEC.md` says a ported command keeps its output proof as a `TestConsole` test.

## Decisions

All in [explorations/effect-test-services/decisions](../../explorations/effect-test-services/decisions/), 2026-11-29:

- [One goal, three lanes](../../explorations/effect-test-services/decisions/2026-11-29-one-goal-three-lanes.md)
- [vi's fake timers for the idle sweep only](../../explorations/effect-test-services/decisions/2026-11-29-vi-timers-for-the-idle-sweep-only.md)
- [A law for real waits, with a ledger](../../explorations/effect-test-services/decisions/2026-11-29-a-law-for-real-waits-with-a-ledger.md)
- [TestSchema named for new codec tests](../../explorations/effect-test-services/decisions/2026-11-29-testschema-named-for-new-codec-tests.md)
- [All of clock; gaps and gains elsewhere](../../explorations/effect-test-services/decisions/2026-11-29-all-of-clock-gaps-and-gains-elsewhere.md)
- [Exact refusal words only where ours](../../explorations/effect-test-services/decisions/2026-11-29-exact-refusal-words-only-where-ours.md)
- [Command output tested at the seams](../../explorations/effect-test-services/decisions/2026-11-29-command-output-tested-at-the-seams.md)
- [Server logs reach TestConsole](../../explorations/effect-test-services/decisions/2026-11-29-server-logs-reach-testconsole.md)
- [sayError's spies fixed, and "once" asserted](../../explorations/effect-test-services/decisions/2026-11-29-sayerror-spies-fixed-and-once-asserted.md)
- [A ported command keeps its output proof as a test](../../explorations/effect-test-services/decisions/2026-11-29-a-ported-command-keeps-its-output-proof-as-a-test.md)
- [The outcome rows' budget in processor time](../../explorations/effect-test-services/decisions/2026-11-29-the-outcome-rows-budget-in-processor-time.md)
- [The brief matches](../../explorations/effect-test-services/decisions/2026-11-29-the-effect-test-services-brief-matches.md)
- [The law has named exceptions](../../explorations/effect-test-services/decisions/2026-11-29-the-law-has-named-exceptions.md),
  which widens the second above
- [Three commands left out of the seams](../../explorations/effect-test-services/decisions/2026-11-29-three-commands-left-out-of-the-seams.md),
  which corrects the seventh
- [The law stays as decided](../../explorations/effect-test-services/decisions/2026-11-29-the-law-stays-as-decided.md)

The temporary retries came from Benjamin's decision to retry until the tests moved to TestClock
(`explorations/ideal-architecture/DECISIONS.md`, 2026-11-22).
