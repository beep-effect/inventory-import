---
type: History
title: "Retry schedules on the platform's sagas, and the threshold proposed upstream"
description: "Step 5 gives CreateItems and TakeBackItems a retry schedule on the engine, says which of the sagas' retries are durable after it, and writes the upstream proposal that would lower the in-memory threshold."
---

# Step 5, the sagas' retry schedules

Done on 2026-12-10, on the reading of [step 0](2026-12-10-step-0-vendored-engine.md). The orchestrator ruled that any
patch to the vendored build waits on `goals/alchemy-off-the-pin`, so the threshold is not lowered in `vendor/alchemy`
or `packages/patches`. The proposal for upstream is the last section.

## What the vendored build does with `DurableClock.InMemoryThreshold`

Nothing. No file of the 23 tarballs in `vendor/alchemy/` names it (step 0's search). Effect reads it in
`DurableClock.sleep` (`effect` 4.2.1, `src/workflow/DurableClock.ts` 80-83 for the reference and its 60 second default,
119-128 for the read): a wait at or under it is an activity named `DurableClock/<name>` whose body is `Effect.sleep`; a
longer one is the engine's `scheduleClock`. The Durable Object engine provides only `WorkflowInstance`,
`WorkflowEngine` and its `CurrentExecution` to a run (`alchemy-62821d8.tgz`, `package/src/Workers/DurableObjectEngine.ts`
489-500), so a run reads the default: 60 seconds.

## What changed

The platform has two sagas, both in `packages/catalog/domain/src/Item/`: `CreateItems` (a confirm's items written a
piece of 64 at a time) and `TakeBackItems` (a take-back's items walked a piece of 64 at a time). Their policies
(`WriteOnConfirm`, `TakeBackItemsOnTakenBack`) already retried the start, in the policy's fiber, as step 0 read.

A step of a saga that finds the platform not ready is now an activity with an error schema and an `Activity.retry`
schedule (`packages/catalog/domain/src/internal/stepRetry.ts`):

- **Not ready** is `StorageUnavailable` (the store not reached) or `ConsistencyTimeout` (`ItemRows` had not written a
  piece's rows in its minute of patience). Before, both died at once inside the activity. A refusal of a command (an
  item that refuses a planned row, a reused command id) is not retried: it stays the step's defect.
- **The schedule** (`stepSchedule`) is four more tries, 10 s, 30 s, 90 s and 270 s after the try before. When they are
  spent, the step dies with `Invariant` as it did before, naming the step and the failure's tag.
- **The steps that carry it** are `CreateItems.rows/<n>`, `TakeBackItems.read` and `TakeBackItems.items/<n>`. The two
  `finished` steps send one command whose failures are refusals, so they carry none.

A piece tried again sends its commands again under the same command ids, so nothing is written twice; it waits again
for `ItemRows`.

## Which retries are durable after this goal

| Retry | Where it runs | Durable? |
| --- | --- | --- |
| A try of a saga's step (each `CreateItems.rows/<n>`, `TakeBackItems.read`, `TakeBackItems.items/<n>` attempt) | `Activity.retry` keys each attempt `<name>/<attempt>` in the execution's journal (`DurableObjectEngine.ts` 156-197) | **Yes.** A finished try, failed or not, is stored and replayed, never run again. A run that stops between tries goes on from the try it reached. |
| The time of each try (`Activity.retry/<name>/<n>`) | An activity (`effect` `src/workflow/Activity.ts` 376) | **Yes.** Stored, so the schedule replays from the recorded times. |
| The 10 s and 30 s waits | `DurableClock.sleep` at or under 60 s: an in-memory `Effect.sleep` inside an activity | **No.** An isolate that stops during the wait waits it again in full on replay. Only the wait is lost; the tries already made are kept. |
| The 90 s and 270 s waits | `DurableClock.sleep` over 60 s: `scheduleClock`, one alarm, the first due time kept (`DurableObjectEngine.ts` 227-248) | **Yes.** The wait survives a stop of the isolate, and the run wakes at its due time. |
| A policy's retry of a saga's start (200, 400, 800 ms) | `Effect.retry` in the policy's fiber (`Policy.ts` 231-246) | **No**, as step 0 read. A crash during it leaves the start to the platform's redelivery; the start is keyed, so a retried start starts nothing twice. |
| A run whose callback died | The alarm callback's own policy (`AlarmCallback.ts` 41-51, 84-85): 2 s doubling, 12 attempts, then hourly | **Yes**, and unchanged: it is the engine's, not the sagas'. |
| A step's read before any activity (`CreateItems` reads the import and its staged plan at the top of the run) | The run itself | **Not a retry.** A store not reached there dies the run, which the redelivery above runs again. |

## The tests

- `packages/catalog/domain/test/StepRetry.test.ts`: the schedule on the test clock tries at 0, 10, 40, 130 and 400
  seconds and then gives up; on the engine's in-memory layer a step not ready twice succeeds on its third try and is not
  tried again on resume, and a step whose four tries are spent fails the run and stays failed.
- `packages/catalog/domain/test/CreateItems.test.ts`, "a piece whose rows ItemRows held past its minute of patience is
  tried again, and the import is marked written": `ItemRows` held for 100 seconds of the test clock, then let through;
  the import is marked written with its 70 items. Before this step that hold failed the run at its minute.
- `TakeBackItems` carries the same step through the same helper; no test of its own holds `ItemRows` past a piece's
  patience.

## The proposal for upstream

**What.** Let the Durable Object engine set `DurableClock.InMemoryThreshold` for the runs it executes, and default it
low (zero, or a few seconds), instead of leaving Effect's 60 seconds.

**Where.** `package/src/Workers/DurableObjectEngine.ts` in alchemy-run/alchemy, at the pin `62821d8`:

- `makeDurableObjectEngine` (line 70) takes an `inMemoryThreshold?: Duration.Input` on its `host` options, or a second
  argument.
- The `run` effect provides it beside the instance and the engine: one more member of the `Layer.mergeAll` at lines
  490-500, `Layer.succeed(DurableClock.InMemoryThreshold, threshold)`. The import of `DurableClock` joins
  `Workflow, WorkflowEngine` from `effect/workflow` (line 13).

**Why.** On Cloudflare a Durable Object's isolate is evicted when it is idle or redeployed, well inside a minute. A
wait at or under 60 seconds is an `Effect.sleep` inside an activity, which is not stored until it ends, so an eviction
loses it and the replay waits it again from the start; a run that keeps being evicted can wait for ever. The engine
already arms one alarm per clock and keeps the first due time (227-248), so a short clock costs one row in
`workflow_clock` and one alarm, and every `Activity.retry` schedule and `DurableClock.sleep` on Workers becomes
durable. The in-memory engine (`alchemy.run-domain`, `InMemoryWorkflows.ts` 235-254) needs no change: nothing there
outlives the process.

**Here, before upstream.** `InMemoryThreshold` is a `Context.Reference`, so a saga could provide it itself around its
run without a patch. This step does not: it is a change to how every wait of the run is executed, the test hosts
would then need their timers driven for short waits, and the ruling holds the threshold to the off-pin goal. The
schedule's last two waits are already over the threshold and durable.
