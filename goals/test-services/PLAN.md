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
| 1 | The law and the words | The law (`Laws/Waits.check.ts`, on the pattern of `Scripts.check.ts`), its ledger `ledgers/waits.json` generated from the tree, and its exceptions list, empty. The standards: `engineering.md`, `schema-first.md` SF-7, `config-and-logs.md`, `building.md` "Tests", `laws.md`. The sentence in `goals/commands-only/SPEC.md`. TC-22 and TC-23, which need no source change. The ledger it starts with: 33 test and fixture files with 153 places, and 6 source files with 10 reads of `DateTime.nowUnsafe`. | doing |
| 2 | The client on TestClock | Source first: TC-25 with TC-28 (their two times are compared), TC-26. Then TC-4, TC-5, TC-6, TC-7, TC-9, TC-31. In `Model.atoms.test.ts`, `until` (`:157-160`, a poll every 10 ms for up to 5 s on a `Schedule`) and `withJumps` (`:166-170`, vi's fake timers with `shouldAdvanceTime`) move too: the law sees neither, so its count for the file can reach 0 while they still wait in real time. | todo |
| 3 | The catalog's screens on TestClock | TC-10 first. Source: TC-27, TC-29, TC-30. Then TC-11, TC-12, TC-13, and the new test TC-16. | todo |
| 4 | The app and the rest; the retries out | TC-1, TC-2, TC-3, TC-14, TC-15; the new tests TC-17 to TC-21; `packages/ui/src/Dates.ts:35`, its one read of `DateTime.nowUnsafe` now (D-14 named two, at `:32` and `:47`; now class C), with `packages/ui/test/Dates.test.ts:20`, whose vi fake `Date` stands in for that read of ours, no library's, and moves to `TestClock` with it; a comment naming the library in `packages/ui/test/TableSearch.test.ts:10` and `packages/ui/test/TableAddress.test.ts:49`, `:136` (below); `OutcomeRows.property.test.ts:421` in processor time. **Benjamin's:** the list of exceptions, each with its reason (below). Then the ledger empty; `realTime` and `vitest.retries.ts` deleted. | todo |
| 5 | Printed output at the seams | `consoleMark` and `printedSince` to `test/support/`. TO-3, TO-4, TO-5, TO-6, TO-11, TO-12, TO-13. TO-1, TO-2. TO-15. TO-7 to TO-10. TO-14. | | doing |
| 6 | The codecs | TS-30, TS-31, then TS-32 to TS-35 (TS-33 by cases, not the round trip; TS-34 is one case, the half-millionth tie). TS-37 to TS-40. The round trips TS-2, TS-8, TS-9, TS-10, TS-12, TS-13, TS-20 (fixed delimiter), TS-28. TS-1: each refused text a failure named per input. Our own words: TS-7, TS-23. | todo |

Pull request 2 needs 1 merged (the ledger). 3 needs 2 (TC-28 moves with TC-25). 4 needs 2 and 3 (the ledger empties
there). 5 and 6 need only 1, for the standards, and may run beside the others.

## Pull request 5, row by row

Each new test was seen to fail once, with the behaviour or the expectation broken, then restored.

- Helpers: `consoleMark` and `printedSince` moved to `packages/tooling/tool/cli/test/support/console.ts`, with
  `consoleLines` and `linesSince` beside them; `SchemaIdiomsCommand.test.ts` and `EffectIdiomsCommand.test.ts` use
  them from there.
- TO-3 done: `test/Report.test.ts` (`emit`: out lines to `logLines`, err lines to `errorLines`, `CheckFailed`, the count).
- TO-4 done: `test/CheckAffects.test.ts`, "check affects, as it prints" (`run=true`, `run=false` as the last line).
- TO-5 done: `test/Scripts.test.ts` (`scriptsHookMain` prints the rendered refusal on standard error, `HookRefused`).
- TO-6 done: `test/CheckSummary.test.ts` (`\nCheck failures` and the `NoRun` sentence on standard error).
- TO-11 done: `test/Infra.test.ts` (setup's and export's stop sentences on standard error, `CheckFailed`).
- TO-12 done: `test/Root.test.ts` (`--help` names the 18 groups and commands mounted; an unknown flag on standard error).
- TO-13 done by a source change: the closing pipeline of `bin.main.ts` moved, unchanged in behaviour, to
  `saysWhyItFailed` in `src/Cli.task.ts`, which `bin.main.ts` calls; `test/Cli.test.ts` tests it. `Startup.test.ts`
  holds.
- TO-1 done: `packages/drivers/openrouter/test/OpenRouter.test.ts` reads `Logger.consoleStructured`'s objects from
  `TestConsole`; the annotations stay data, so nothing it asserted was lost.
- TO-2 done: `packages/drivers/better-auth/test/BetterAuth.layer.test.ts` the same; still exactly one warning.
- TO-15 done: `TestFetch` (`apps/inventory/test/server/support/app.ts`) merges the building test's `Console` into the
  app's layer; `logMark` and `loggedSince` read it. `Security.test.ts` holds a refused cross-site write's log: the
  site that asked, once, and none of the cookie, the bearer token or the row content it carried.
- TO-7 done: `AddressLimit.test.ts`, "a count that fails" (the sentence and its cause).
- TO-8 done: `Security.test.ts`, `logRefused` (the message, the origin and fetch site, nothing else).
- TO-9 done: `ModelGateway.test.ts` (`usageMember` over an unreachable binding: 502, and the log with its cause).
- TO-10 done: `Observability.test.ts` (one cause reported twice is one line; `LOG_LEVEL=Warn` hides info; the
  development default is pretty; a request that dies, through `TestFetch`, is one report at Error with its cause).
- TO-14 done: `packages/client/test/SayError.test.ts` spies on `console.log` in all 13 places, and a new test asserts
  one call for one failure said three times. `sayError` and its callers are unchanged.
- Not here, by decision: `check changed`, `decisions list`, `pr`.

## The law's exceptions (pull request 4, Benjamin's)

The law refuses places no row moves, because a library reads the real clock there or the wait is the point. Known
on `main` at `0729900d`; the list is taken again from the law's own output before it is put to him:

- `packages/client/test/Freshness.atoms.test.ts:48` (TC-8): `Atom.swr`'s freshness reads `Date.now()`.
- `packages/catalog/web/test/SessionAsked.test.ts:161`, and any test that crosses the registry's idle sweep.
- `packages/tooling/tool/cli/test/PrSession.test.ts:51`: a live wait beside a `TestClock` adjust, on purpose.
- `packages/review/test/SavedProgress.test.ts:60`, `packages/client/test/Counting.fixture.ts:159`,
  `Retries.slow.test.ts:38`, `ReviewRegion.atoms.test.ts:646`: each read first; moved if it can be.
- `TableAssistant.screen.tsx:349`: a `DateTime.nowUnsafe` read in a screen; moved if it can be.
- vi's fake timers stay in `ItemsTableAddress.test.ts` (the vendored one-timer) and `apps/model/test/SignIn.test.ts`
  (Better Auth's `Date`); the law does not refuse them, and each says why in a comment.
- vi's fake timers in two tests no row names, which no comment yet explains: `packages/ui/test/TableSearch.test.ts:10`
  fakes the `setTimeout` of `Atom.debounce` (the search box's 300 ms typing pause,
  `packages/ui/src/internal/TableSearch.atoms.ts:171`), and `packages/ui/test/TableAddress.test.ts:49`, `:136` fake
  the `setTimeout` of the vendored one-timer (`packages/ui/src/components/data-table/data-table-state.ts:198`, the
  typed filter's wait). Each gets its comment, and stays if Benjamin agrees.
- Not exceptions, but on vi's fake timers too: `packages/ui/test/Dates.test.ts:20` fakes `Date` for our own read
  (`packages/ui/src/Dates.ts:35`), and moves with it in this pull request; `packages/client/test/Model.atoms.test.ts:168`
  is TC-5, in pull request 2.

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
