/**
 * The guard's own program: it polls the process table until the run it guards has ended, and ends that run itself
 * when the run's owner is killed outright, or has the owner end it when the `bun run` that launched the owner is.
 * What each poll decides is `guardStepOf`'s; this reads the table, sends what a fresh read proves, and sleeps.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

import { ProcessSignals } from "../Check/ProcessSignals.service.ts"
import type { ProcStat, ProcessIdentity, ProcessSignal, ProcessState } from "../Check/ProcessTable.schema.ts"
import { identityStateOf } from "../Check/ProcessTable.schema.ts"
import type { ProcUnreadable } from "../Check/ProcessTable.service.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import type { GuardEnd, GuardOrder } from "./RunGuard.schema.ts"
import { GuardPhase, GuardStep, SignalTarget, guardStepOf, pollEvery, provedNow } from "./RunGuard.schema.ts"

/**
 * Whether the process `identity` names still runs, read by its own pid: the guard keeps no parent link, so an owner
 * given to pid 1 when its launcher died is read the same.
 */
const stateOf = Effect.fnUntraced(function* (
  identity: ProcessIdentity
): Effect.fn.Return<ProcessState, never, ProcessTable> {
  const table = yield* ProcessTable
  const stat = yield* table.stat(identity.pid)
  const gone = O.isSome(stat) ? false : yield* table.gone(identity.pid)
  return identityStateOf({ identity, stat, gone })
})

/**
 * The owner's state and the launcher's, read only while the guard watches; Unknown and none otherwise, since nothing
 * then depends on them. The launcher is none when the order names none.
 */
const watchedStatesOf = Effect.fnUntraced(function* (input: {
  readonly order: GuardOrder
  readonly phase: GuardPhase
}): Effect.fn.Return<{ readonly owner: ProcessState; readonly launcher: O.Option<ProcessState> }, never, ProcessTable> {
  if (!GuardPhase.$is("Watching")(input.phase)) return { owner: "Unknown", launcher: O.none() }
  const owner = yield* stateOf(input.order.owner)
  if (O.isNone(input.order.launcher)) return { owner, launcher: O.none() }
  const launcher = yield* stateOf(input.order.launcher.value)
  return { owner, launcher: O.some(launcher) }
})

/**
 * The table, with direct reads of any recorded processes the listing missed and the PIDs proved gone.
 *
 * @category getters
 */
export const readingOf = Effect.fnUntraced(function* (
  recorded: ReadonlyArray<ProcessIdentity>
): Effect.fn.Return<
  O.Option<{ readonly stats: ReadonlyArray<ProcStat>; readonly provedGone: HashSet.HashSet<number> }>,
  never,
  ProcessTable
> {
  const table = yield* ProcessTable
  const listed = yield* Effect.option(table.stats)
  if (O.isNone(listed)) return O.none()
  const listedIn = (rows: ReadonlyArray<ProcStat>) => (identity: ProcessIdentity) =>
    A.some(rows, (stat) => stat.pid === identity.pid)
  // A process may be missing from one scan while it runs (a read that failed): it is read again on its own.
  const missing = A.filter(recorded, (identity) => !listedIn(listed.value)(identity))
  const reread = yield* Effect.forEach(missing, (identity) => table.stat(identity.pid), { concurrency: 1 })
  const found = A.getSomes(reread)
  const unread = A.filter(missing, (identity) => !listedIn(found)(identity))
  const proofs = yield* Effect.forEach(
    unread,
    (identity) => Effect.map(table.gone(identity.pid), (gone) => (gone ? O.some(identity.pid) : O.none<number>())),
    { concurrency: 1 }
  )
  return O.some({ stats: A.appendAll(listed.value, found), provedGone: HashSet.fromIterable(A.getSomes(proofs)) })
})

/** Whether the kernel accepted the signal, sent only while a fresh read proves the target still the run's. */
const sendProved = Effect.fnUntraced(function* (input: {
  readonly target: SignalTarget
  readonly signal: ProcessSignal
}): Effect.fn.Return<boolean, never, ProcessTable | ProcessSignals> {
  const table = yield* ProcessTable
  const signals = yield* ProcessSignals
  const pid = SignalTarget.$match(input.target, {
    Process: ({ identity }) => identity.pid,
    Group: ({ witness }) => witness.pid
  })
  const stat = yield* table.stat(pid)
  if (!provedNow({ target: input.target, stat })) return false
  return yield* SignalTarget.$match(input.target, {
    Process: ({ identity }) => signals.toProcess({ pid: identity.pid, signal: input.signal }),
    Group: ({ group }) => signals.toGroup({ group, signal: input.signal })
  })
})

/** One poll: the owner's state and one reading of the table, and what they decide. */
const pollOnce = Effect.fnUntraced(function* (input: {
  readonly order: GuardOrder
  readonly phase: GuardPhase
  readonly self: number
}): Effect.fn.Return<GuardStep, never, ProcessTable> {
  const { launcher, owner } = yield* watchedStatesOf({ order: input.order, phase: input.phase })
  const reading = yield* readingOf(A.prepend(input.phase.run, input.order.target))
  const now = yield* DateTime.now
  return guardStepOf({ order: input.order, phase: input.phase, owner, launcher, reading, self: input.self, now })
})

/** Deliver every target in order. The first stop gets another poll if both its witness and fallback disappear. */
const phaseAfterSend = Effect.fnUntraced(function* ({
  phase,
  step
}: {
  readonly phase: GuardPhase
  readonly step: Extract<GuardStep, { readonly _tag: "Send" }>
}): Effect.fn.Return<GuardPhase, never, ProcessTable | ProcessSignals> {
  const deliver = (targets: ReadonlyArray<SignalTarget>) =>
    Effect.forEach(targets, (target) => sendProved({ target, signal: step.signal }), { concurrency: 1 })
  const sent = yield* deliver(step.targets)
  if (!GuardPhase.$is("Watching")(phase) || A.some(sent, (accepted) => accepted)) return step.next
  const fallback = yield* deliver(step.fallback ?? [])
  return A.some(fallback, (accepted) => accepted) ? step.next : GuardPhase.Watching({ run: step.next.run })
})

/**
 * Guards the run `order` names: polls the table, sends each signal a poll decides only to what a fresh read proves
 * still the process it recorded, and returns why it stopped.
 *
 * **Details**
 *
 * It fails only when it cannot read its own stat, which leaves it no way to keep itself out of the run. An interrupt
 * (its owner's SIGTERM at the end of a normal run, or of a run the guard asked the owner to end) stops it at once: no
 * phase leaves a process stopped, so there is nothing to undo.
 *
 * @category programs
 */
export const keepGuard = Effect.fn("Guard.keep")(function* (
  order: GuardOrder
): Effect.fn.Return<GuardEnd, ProcUnreadable, ProcessTable | ProcessSignals> {
  const table = yield* ProcessTable
  const own = yield* table.self
  let phase: GuardPhase = GuardPhase.Watching({ run: [] })
  for (;;) {
    const step: GuardStep = yield* pollOnce({ order, phase, self: own.pid })
    if (GuardStep.$is("Exit")(step)) return step.end
    phase = GuardStep.$is("Send")(step) ? yield* phaseAfterSend({ phase, step }) : step.next
    yield* Effect.sleep(pollEvery(phase))
  }
})
