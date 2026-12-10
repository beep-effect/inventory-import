---
type: Plan
title: "workflow-table, plan"
description: "The steps of the workflow-table goal: a reading of the vendored engine, the schemas, the pure check and reducer, the contracts with in-memory adapters, the runner on the saga engine, retry schedules on the platform's sagas, and the close."
---

# Plan

The [specification](SPEC.md) gives the objective and the acceptance; the
[brief](../../explorations/builder-runtime/BRIEF.md) the sketch and the rabbit holes. The goal is closed: the
closing note is at the end. Each step is one pull request off `main`, none stacked on another. Steps 1
to 3 are worth having alone: a workflow as data, checked on save and stepped in memory, with no service added.
Status is `todo`, `doing`, `done` or `dropped`.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | Read the vendored Alchemy build (`vendor/alchemy/`): what it does with `DurableClock.InMemoryThreshold`, how an activity's result is journaled and resumed, and how a policy's `retry` schedule is run. Write it in a history file | The history file, citing files and lines of the vendored source | | done |
| 1 | The package, made with `bun run beep create-package` (its name and family recorded in the history file), and the eight schemas of the SPEC's first acceptance line, with `DefinitionProblem` and `StepOutcome` as tagged unions | The package's tests decode a valid definition and refuse an invalid one; CI green | 0 | done |
| 2 | `checkDefinition` and `step`, pure, with property tests over generated definitions and event sequences, and the version rule of objective 4 in the snapshot | The tests of the SPEC's second, third and fifth acceptance lines; the two broken variants seen to fail | 1 | done |
| 3 | The contracts `WorkflowCatalog`, `WorkflowDefinitions` and `WorkflowRunner` with in-memory adapters and a test catalogue; the first vertical slice as a story test | The SPEC's fourth acceptance line | 2 | done |
| 4 | The runner as an Effect workflow on the engine, each catalogue action an activity, on the engine's test layer | The SPEC's sixth acceptance line | 0, 3 | done |
| 5 | Retry schedules on the platform's sagas; the threshold lowered in the vendored build or proposed upstream, as step 0's reading allows | The history file of the SPEC's seventh acceptance line; the sagas' tests | 0; `goals/alchemy-off-the-pin` for any patch to the vendored build | done |
| 6 | Close: SPEC `status: done`, Acceptance checked, the closing note below, in a Markdown-only pull request | `bun run beep goals done workflow-table` prints complete | 1 to 5 | done |

## What the design left unchecked

- Whether an activity's result is journaled and not run twice on resume on Alchemy's engine as vendored. Effect's
  workflows are designed so; step 4 tests it here.
- Whether the vendored build lowers the in-memory threshold. The research read a local checkout, which does not.
- Walking a definition's graph on save was said by one research lane and checked by no sceptic. `checkDefinition`
  is written here with its own tests.

## Closing note

2026-12-10. Every step is in `main`, and every acceptance line in [SPEC.md](SPEC.md) was checked against `main` at
`c9a3f62fd` before it was ticked. The last line is made true by the merge of this pull request.

What changed. `@beep/workflow` (`packages/foundation/modeling/workflow`, made by `bun run beep create-package`)
holds a customer's workflow as data: the eight schemas, the pure `checkDefinition` and `step`, and the contracts
`WorkflowCatalog`, `WorkflowDefinitions` and `WorkflowRunner` with in-memory adapters. The runner also runs on the saga
engine, each catalogue action an activity. The platform's two sagas, `CreateItems` and `TakeBackItems`, retry a step
that finds the platform not ready on the engine (`Activity.retry`, four more tries over about seven minutes).

Pull requests: steps 1 to 3 in #1593, which landed in the batch #1594 and was taken back out of it, then again in
#1602; step 0 in #1652; step 4 in #1656; step 5 in #1684. Each names `goals/workflow-table`.

Where each acceptance line was checked:

| Line | Where |
| --- | --- |
| The eight schemas decode and refuse | `test/WorkflowSchemas.test.ts`, `test/WorkflowSchemas.property.test.ts`; merged in #1602, whose gate refuses a red run |
| The four problems of objective 2 | `test/CheckDefinition.test.ts`, one test each, and one for a valid definition |
| The property over definitions and events | `test/Step.property.test.ts`, two `it.prop` |
| The first vertical slice | `test/Workflow.story.test.ts` |
| Version 2 saved mid-run | `test/Workflow.story.test.ts` and `test/Step.property.test.ts` ("keeps the definition the snapshot started on") |
| The action journaled on the engine | `test/EngineRunner.test.ts` |
| The threshold and the durable retries | [step 0](history/2026-12-10-step-0-vendored-engine.md), [step 5](history/2026-12-10-step-5-saga-retries.md) |
| The broken variants | `stepIgnoringGuards` in `test/Step.property.test.ts`, `checkSkippingReachability` in `test/CheckDefinition.test.ts` |

What was learned.

- **An activity's result is journaled, a failure too.** The engine test names what it found, as the line allows: an
  action that fails is stored with its failure, so resume replays the stored exit, the effect runs once and the run
  stays failed. It does not run the action again and succeed. A step that should be tried again is given an
  `Activity.retry` schedule, as step 5 does for the sagas, not left to resume.
- **The vendored build does not lower the in-memory threshold.** It never names `DurableClock.InMemoryThreshold`, so
  a wait of 60 seconds or less is an `Effect.sleep` inside an activity and is lost if the isolate stops. The sagas'
  10 s and 30 s waits are not durable; the 90 s and 270 s ones are. The change is proposed upstream in step 5's
  history and not patched here: any patch to the vendored build waits for `goals/alchemy-off-the-pin`.
- **Walking a definition's graph on save** is now checked by its own tests, including a check that skips reachability
  and is seen to miss an unreachable state.

Not checked here. Whether each pull request went through `bun run beep pr merge` was read from GitHub's merge record
(merged by the gate's account or by the merge queue; #1593 shown merged when the batch #1594 landed through the
gate), not from the gate's own log. No test was run for this close: the tests named above were read, and their CI runs
are the ones of the pull requests that merged them.
