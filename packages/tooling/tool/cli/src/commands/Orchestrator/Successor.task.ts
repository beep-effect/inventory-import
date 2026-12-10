/**
 * Filling a lapsed lease: the register row that records the successor's start is written, then one T3 thread is
 * started on this machine with `/orchestrate` and the lapsed record, then the row is changed to name that thread.
 *
 * **Details**
 *
 * Must not break: the row is written before the thread is started, on the tip read and without force, so of two
 * timers that find the same lapse only the one whose write lands starts a thread; the other is refused (`StaleTip`),
 * reads the record again and starts nothing. A start the T3 CLI refuses leaves the row pending, and the timer tries
 * again once a sweep has passed.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { SessionKey } from "../Pr/Provenance.schema.ts"
import { StaleTip } from "./Role.errors.ts"
import type { Generation, RegisterUnitId, RoleTip } from "./Role.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"
import {
  successorGeneration,
  successorOpening,
  successorRow,
  successorStarted,
  successorUnit
} from "./Successor.rules.ts"
import type { SuccessorAccount } from "./Successor.schema.ts"
import { SuccessorOutcome } from "./Successor.schema.ts"
import { ThreadStart } from "./ThreadStart.service.ts"

/** After a write another session beat: the record read again, and a fresh successor or a claim said; else `Raced`. */
const afterRace = Effect.fn("Orchestrator.successorRace")(function* (
  generation: Generation
): Effect.fn.Return<SuccessorOutcome, never, RoleStore | ThreadStart> {
  const store = yield* RoleStore
  const threads = yield* ThreadStart
  const tip = yield* Effect.result(store.read)
  if (Result.isFailure(tip)) return SuccessorOutcome.cases.RecordFailed.make({ said: tip.failure.said })
  const machine = yield* threads.machine
  const now = yield* DateTime.now
  return successorRow({ current: tip.success.record, now, machine }).pipe(
    Result.match({
      onFailure: (settled) => settled,
      onSuccess: () => SuccessorOutcome.cases.Raced.make({ generation })
    })
  )
})

/** The started thread named in the successor's row, on the tip read now; said, never raised, when it cannot be. */
const recordStarted = Effect.fn("Orchestrator.successorRecorded")(function* (ask: {
  readonly threadId: SessionKey
  readonly generation: Generation
  readonly unit: RegisterUnitId
}): Effect.fn.Return<SuccessorOutcome, never, RoleStore | ThreadStart> {
  const store = yield* RoleStore
  const threads = yield* ThreadStart
  const machine = yield* threads.machine
  const unrecorded = (said: string): SuccessorOutcome =>
    SuccessorOutcome.cases.StartedUnrecorded.make({
      generation: ask.generation,
      threadId: ask.threadId,
      unit: ask.unit,
      said
    })
  const tip = yield* Effect.result(store.read)
  if (Result.isFailure(tip)) return unrecorded(tip.failure.said)
  const now = yield* DateTime.now
  const converted = successorStarted({ current: tip.success.record, now, threadId: ask.threadId })
  if (O.isNone(converted)) {
    return unrecorded("the record was claimed or moved before the row could name the thread")
  }
  const written = yield* Effect.result(
    store.write({
      expected: tip.success,
      record: converted.value,
      message: `orchestrator successor started: thread ${ask.threadId} for generation ${ask.generation} on ${machine}`
    })
  )
  return written.pipe(
    Result.match({
      onFailure: (failure) => unrecorded(failure.said),
      onSuccess: () =>
        SuccessorOutcome.cases.Started.make({
          generation: ask.generation,
          threadId: ask.threadId,
          machine,
          unit: ask.unit
        })
    })
  )
})

/**
 * Fills a lapsed lease from the tip the delivery read: writes the successor's row, starts one thread on this machine
 * with `/orchestrate` and the lapsed record on the account given, and names the thread in the row. A successor row
 * younger than one sweep's interval starts nothing (`Waiting`), and so does a write another session beat.
 *
 * @category programs
 */
export const orchestratorSuccessor = Effect.fn("Orchestrator.successor")(function* (ask: {
  readonly tip: RoleTip
  readonly account: SuccessorAccount
}): Effect.fn.Return<SuccessorOutcome, never, RoleStore | ThreadStart> {
  const store = yield* RoleStore
  const threads = yield* ThreadStart
  const machine = yield* threads.machine
  const now = yield* DateTime.now
  const planned = successorRow({ current: ask.tip.record, now, machine })
  if (Result.isFailure(planned)) return planned.failure
  const record = planned.success
  const generation = successorGeneration(record)
  const unit = successorUnit(generation)
  const written = yield* Effect.result(
    store.write({
      expected: ask.tip,
      record,
      message: `orchestrator successor: starting one for generation ${generation} on ${machine}`
    })
  )
  if (Result.isFailure(written)) {
    return StaleTip.is(written.failure)
      ? yield* afterRace(generation)
      : SuccessorOutcome.cases.RecordFailed.make({ said: written.failure.said })
  }
  const started = yield* Effect.result(threads.start(successorOpening({ record, machine, account: ask.account })))
  if (Result.isFailure(started)) {
    return SuccessorOutcome.cases.StartFailed.make({ generation, unit, said: started.failure.said })
  }
  return yield* recordStarted({ threadId: started.success, generation, unit })
})
