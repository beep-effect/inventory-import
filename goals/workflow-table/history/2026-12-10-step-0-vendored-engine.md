---
type: History
title: "What the vendored Alchemy engine does with the clock threshold, the journal and a retry"
description: "Step 0 reads the pinned Alchemy build for DurableClock.InMemoryThreshold, activity journaling and how a policy retry schedule runs."
---

# Step 0, the vendored engine

Read on 2026-12-10 from the pin in `vendor/alchemy/` (commit `62821d8` of alchemy-run/alchemy pull request 3873, packages at `2.0.0-beta.88`). The sources cited below are the `package/src` trees inside those tarballs. `packages/patches/alchemy.patch` does not touch the workflow engine, the in-memory workflows or the policy layer, so the installed bytes of those files are the tarballs. A search of every `.ts`, `.js` and `.mjs` member of the 23 tarballs found no `InMemoryThreshold`.

## The in-memory threshold

The vendored build never mentions `DurableClock.InMemoryThreshold` and never provides it. Effect's own `DurableClock.sleep` (installed `effect`, `src/workflow/DurableClock.ts` 80-137) reads that reference, whose default is 60 seconds, and only calls the engine's `scheduleClock` when the delay is longer. A delay at or under the threshold becomes an ordinary activity named `DurableClock/<name>` whose body is `Effect.sleep`.

On the Durable Object engine, `scheduleClock` (`alchemy-62821d8.tgz`, `package/src/Workers/DurableObjectEngine.ts` 227-248) inserts the due time once (`INSERT OR IGNORE` into `workflow_clock`, 322-326) and arms one alarm callback. The in-memory engine does the same with the host's timer (`alchemy.run-domain-62821d8.tgz`, `package/src/InMemoryWorkflows.ts` 235-254). Neither engine passes a threshold, so a sleep of 60 seconds or less is not a durable clock. It is an in-memory sleep inside an activity, and an isolate that stops during it does not keep the wait.

That is the reading step 5 is held to. Lowering the threshold would be a patch to this pin, and the pin stays as it is while `goals/alchemy-off-the-pin` waits for a release that reads the v11 store (`explorations/ideal-architecture/decisions/2026-12-10-the-off-pin-move-waits-for-a-release-that-reads-the-v11-store.md`).

## How an activity is journaled and resumed

Each execution is one Durable Object. Its SQLite journal is created in `DurableObjectEngine.ts` 311-332. A run replays the workflow from the top (the engine's own account at 54-59, and the `run` effect at 468-507).

`activityExecute` (`156-197`) keys a row `workflow_activity` by `` `${activity.name}/${attempt}` ``. A row already stored is decoded and returned as `Workflow.Complete`, and the effect is not run. A first completion is inserted (`INSERT OR REPLACE`) only when the effect's result is `Complete`. A result that is still suspended is not stored, so that activity runs again on the next replay. The in-memory engine, which `Domain.InMemory` provides, does the same with a map keyed by workflow, execution, name and attempt (`InMemoryWorkflows.ts` 188-215): a stored exit is returned, and only a `Complete` result is written.

A wake (start, deferred, clock, interrupt, resume) schedules one callback job named `run` (`343-344`, `387-394`). `resume` is that wake (`553`). If `workflow_execution.result` is already set, `run` returns without replaying (`469-470`). A clock keeps the first due time it was given (`227-228`, `233-238`).

## How a policy's `retry` schedule is run

A policy's `retry` option is not an engine schedule. `Policy.toLayer` (`alchemy.run-domain-62821d8.tgz`, `package/src/Policy.ts` 231-246) wraps the handler in `Effect.retry(retry)` and then `Effect.orDie`. The sleeps are ordinary `Effect` sleeps in the policy's fiber. They are not activities and they are not clocks. `WriteOnConfirmLive` passes `Schedule.max([Schedule.exponential("200 millis"), Schedule.recurs(3)])` (`packages/catalog/domain/src/Item/WriteOnConfirm.policy.ts` 66). A crash during that backoff drops the remaining tries. What runs the saga again after that is the platform's redelivery, not the policy schedule.

The Durable Object engine does not read an Effect `Schedule` either. A run whose callback dies is redelivered by the alarm callback's default policy (`package/src/Workers/Workerd/AlarmCallback.ts` 41-51 and 84-85): 2 seconds, doubling, 12 attempts, then every hour (`parkedDelay` 3_600_000). The engine's `makeCallback(RUN, …)` (`DurableObjectEngine.ts` 390) does not pass its own policy, so it gets that default. A new journal entry advances `workflow_progress` in the same transaction (`378-383`, passed along at `391-394`) so the next wake after a successful step is not charged the previous failure's delay. Calls into the object that fail in transit are a separate retry: exponential from 100 milliseconds, at most 2 seconds apart, 35 times (`602-608`).

`Activity.retry` with a schedule, which no saga calls today, would sleep through `DurableClock.sleep` (`effect` `src/workflow/Activity.ts` 352-394). On this engine that sleep is durable only when the delay is over 60 seconds. A shorter delay is the in-memory activity above. The client's wait for a stored result (`package/src/Workflows.ts` 315 and 395-401) is another in-process poll, `Schedule.min` of exponential from 100 milliseconds and 5 seconds apart, and it is not a policy retry.
