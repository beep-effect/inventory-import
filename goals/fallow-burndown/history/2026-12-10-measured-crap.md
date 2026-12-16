---
type: History
title: Measured CRAP on the last flagged functions
description: Step 7's closing round of 2026-12-10, measured coverage for the 17 functions the health run still estimated at CRAP 30 or more, tests for agent-record's ten, the rehearsal functions that run only in workerd with their behaviour proof, and the six scratchpad functions left outside the scope.
---

# Measured CRAP on the last flagged functions

The health run on main of 2026-12-10 ([run 48612752755](https://github.com/beep-effect/inventory-import/actions/runs/48612752755),
fallow 3.55.0, on `1eed4cf27`) estimated 17 functions at CRAP 30 or more: 10 in `packages/tooling/tool/agent-record`, 2
in `apps/model` and 6 in `scratchpad/experiments/ontology`. All 17 were estimates (no coverage input). The
[CRAP decision](../../../explorations/fallow/decisions/2026-12-04-fallow-crap-proof.md) asks for measured coverage of
each flagged function, then tests for a confirmed risk, or a documented runtime gap with focused behaviour proof.

## How it was measured

The nightly workflow's `complexity-only` dispatch takes a `coverage` input, a JSON list of packages (added on this
branch, `.github/workflows/fallow.yml`, job `crap`). For each package it runs every vitest project of the package, slow
ones included, under `@vitest/coverage-v8` 5.1.2 with coverage of `src/**/*.{ts,tsx}` and an Istanbul JSON report, then
`fallow health <package> --complexity --coverage <report>` with fallow 3.55.0. The report of every function is the
`fallow-crap-<n>` artifact. Bun 1.4.4 on the hosted runner.

| Run | Head | Package | Tests passed | Functions | Istanbul files matched |
| --- | --- | --- | ---: | ---: | ---: |
| [48613570036](https://github.com/beep-effect/inventory-import/actions/runs/48613570036) (before) | `e0dccc8053` | agent-record | 39 in 19 files | 1,368 | 55 of 55 |
| [48614721588](https://github.com/beep-effect/inventory-import/actions/runs/48614721588) (before) | `847b654942` | apps/model | 147 in 28 files | 796 | 29 of 29 |
| [48640005018](https://github.com/beep-effect/inventory-import/actions/runs/48640005018) (after) | `8656698620` | agent-record | 55 in 23 files | 1,493 | 55 of 55 |
| [48640005018](https://github.com/beep-effect/inventory-import/actions/runs/48640005018) (after) | `8656698620` | apps/model | 148 in 29 files | 835 | 29 of 29 |

Artifacts: before, [agent-record](https://github.com/beep-effect/inventory-import/actions/runs/48613570036/artifacts/16436683219)
and [apps/model](https://github.com/beep-effect/inventory-import/actions/runs/48614721588/artifacts/16438645568); after,
[agent-record](https://github.com/beep-effect/inventory-import/actions/runs/48640005018/artifacts/16453486793) and
[apps/model](https://github.com/beep-effect/inventory-import/actions/runs/48640005018/artifacts/16451308745).
The after head is `main` at `321a1c811` with this branch's workflow change, its fingerprint and one decision; no source
file differs.

## agent-record: tests added

The before run measured ten functions at 30 or more, each at 0% coverage: risk confirmed, since no test reached them.
[#1681](https://github.com/beep-effect/inventory-import/pull/1681) (merged as `321a1c811`) added behaviour tests
(`Erase`, `Fingerprint`, `LoopCommands`, `LoopPublication`, `ReplayCut`, `SessionTrace` and `View`, with a process
fixture) and exported the viewer's route as `viewerRoute` so a test can drive it without a socket.

| Function | Cyclomatic | Before: coverage, CRAP | After: coverage, CRAP |
| --- | ---: | ---: | ---: |
| `Erase.command.ts` `runErase` | 7 | 0%, 56.0 | 100%, 7.0 |
| `ReplayCut.task.ts` `judgments` | 7 | 0%, 56.0 | 100%, 7.0 |
| `Viewer.task.ts` the route's handler | 7 | 0%, 56.0 | 100%, 7.0 |
| `SessionTrace.rules.ts` `attributesOf` | 6 | 0%, 42.0 | 100%, 6.0 |
| `SessionTrace.rules.ts` `spans` | 6 | 0%, 42.0 | 100%, 6.0 |
| `Agents.command.ts` `loop-proposal` | 5 | 0%, 30.0 | 100%, 5.0 |
| `Agents.command.ts` `loop-weekly` | 5 | 0%, 30.0 | 100%, 5.0 |
| `Erase.command.ts` `sessionTarget` | 5 | 0%, 30.0 | 100%, 5.0 |
| `Fingerprint.task.ts` `scanChunks` | 5 | 0%, 30.0 | 100%, 5.0 |
| `LoopPublication.task.ts` `readPreparedChange` | 5 | 0%, 30.0 | 100%, 5.0 |

After: no function of agent-record measures 30 or more.

## apps/model: runtime gaps with behaviour proof

Ten functions of `apps/model/src/internal` measure 42.0 or 30.0 at 0% coverage, before and after. Each runs only inside
a Durable Object or Workflow in workerd, which the slow tests start with `wrangler`'s `createTestHarness`; V8 coverage in the
vitest process cannot see that isolate. The run after shows the three slow suites passing in the measured job, so each
function was exercised, and its line count is 0 because of where it ran, not because nothing called it.
`rehearsalCapsules.ts` `orderedParts` (30.0 at 0% with fast tests only, run 48613570036) is reached from node and
measured 100%, 5.0 once the slow project ran.

| Function | Measured CRAP | The behaviour proof, run in workerd |
| --- | ---: | --- |
| `rehearsalEntrypoints.ts` `configuredRun` | 42.0 | [RehearsalEntrypoints.slow.test.ts](../../../apps/model/test/RehearsalEntrypoints.slow.test.ts): a token for another object is refused, the right run captures and restores |
| `rehearsalEntrypoints.ts` `scopeMatches` | 42.0 | the same test: a capture by an object whose name is not the scope's is refused |
| `rehearsalWorkflow.ts` the capture step | 42.0 | [RehearsalWorkflow.slow.test.ts](../../../apps/model/test/RehearsalWorkflow.slow.test.ts), added by [#1680](https://github.com/beep-effect/inventory-import/pull/1680) (`264e641c3`): other runs, malformed names and other objects refused, the capsule's digests checked |
| `rehearsalWorkflow.ts` the restore step | 30.0 | the same test: restore at the source, malformed, other-run and unapproved restores refused, the carried capsule restored |
| `rehearsalStorage.ts` `schemaFrom`, `kvFrom`, `validateStorageMembership`, `validatedContent`, `applyContent`, `receipt` | 30.0 each | [RehearsalStorage.slow.test.ts](../../../apps/model/test/RehearsalStorage.slow.test.ts): a source changed during capture refused, an unapproved, self or invalid restore refused, the snapshot's KV, tables and schema restored exactly, a retry reports `already-restored` |

## The scratchpad: outside the scope

The six functions of `scratchpad/experiments/ontology` stay estimates at 0%, by the
[orchestrator's delegated decision](../../../explorations/fallow/decisions/2026-12-10-scratchpad-experiments-stay-outside-the-crap-cleanup.md):
experiment code outside the decided scope, run by no product path.

| Function | Cyclomatic | Estimated CRAP |
| --- | ---: | ---: |
| `Lake.ts` `layoutOf` | 6 | 42.0 |
| `SqlCompile.ts` `onOwnRow` | 6 | 42.0 |
| `SqlCompile.ts` an arrow at line 1182 | 6 | 42.0 |
| `Evaluate.ts` `Class` | 5 | 30.0 |
| `Sql.ts` an arrow at line 415 | 5 | 30.0 |
| `SqlCompile.ts` an arrow at line 945 | 5 | 30.0 |

## Measured, fallen, estimated

- Measured: the 17 flagged functions, and every function of agent-record (1,493) and apps/model (835) at the head after.
- Fell below 30 after changes: agent-record's ten, by #1681's tests.
- Measured at 30 or more as runtime gaps, each with the behaviour proof above: apps/model's ten.
- Estimates only: the six scratchpad functions.

With these, the closing scan meets the risk target the decision set: every in-scope function at 30 or more is either
tested below it or a named runtime gap with its proof.
