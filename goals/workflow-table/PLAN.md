---
type: Plan
title: "workflow-table, plan"
description: "The steps of the workflow-table goal: a reading of the vendored engine, the schemas, the pure check and reducer, the contracts with in-memory adapters, the runner on the saga engine, retry schedules on the platform's sagas, and the close."
---

# Plan

The [specification](SPEC.md) gives the objective and the acceptance; the
[brief](../../explorations/builder-runtime/BRIEF.md) the sketch and the rabbit holes. The goal is not begun: it
starts when an active goal has closed. Each step is one pull request off `main`, none stacked on another. Steps 1
to 3 are worth having alone: a workflow as data, checked on save and stepped in memory, with no service added.
Status is `todo`, `doing`, `done` or `dropped`.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | Read the vendored Alchemy build (`vendor/alchemy/`): what it does with `DurableClock.InMemoryThreshold`, how an activity's result is journaled and resumed, and how a policy's `retry` schedule is run. Write it in a history file | The history file, citing files and lines of the vendored source | | done |
| 1 | The package, made with `bun run beep create-package` (its name and family recorded in the history file), and the eight schemas of the SPEC's first acceptance line, with `DefinitionProblem` and `StepOutcome` as tagged unions | The package's tests decode a valid definition and refuse an invalid one; CI green | 0 | done |
| 2 | `checkDefinition` and `step`, pure, with property tests over generated definitions and event sequences, and the version rule of objective 4 in the snapshot | The tests of the SPEC's second, third and fifth acceptance lines; the two broken variants seen to fail | 1 | done |
| 3 | The contracts `WorkflowCatalog`, `WorkflowDefinitions` and `WorkflowRunner` with in-memory adapters and a test catalogue; the first vertical slice as a story test | The SPEC's fourth acceptance line | 2 | done |
| 4 | The runner as an Effect workflow on the engine, each catalogue action an activity, on the engine's test layer | The SPEC's sixth acceptance line | 0, 3 | done |
| 5 | Retry schedules on the platform's sagas; the threshold lowered in the vendored build or proposed upstream, as step 0's reading allows | The history file of the SPEC's seventh acceptance line; the sagas' tests | 0; `goals/alchemy-off-the-pin` for any patch to the vendored build | doing |
| 6 | Close: SPEC `status: done`, Acceptance checked, the closing note below, in a Markdown-only pull request | `bun run beep goals done workflow-table` prints complete | 1 to 5 | todo |

## What the design left unchecked

- Whether an activity's result is journaled and not run twice on resume on Alchemy's engine as vendored. Effect's
  workflows are designed so; step 4 tests it here.
- Whether the vendored build lowers the in-memory threshold. The research read a local checkout, which does not.
- Walking a definition's graph on save was said by one research lane and checked by no sceptic. `checkDefinition`
  is written here with its own tests.
