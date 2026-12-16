/**
 * The detached group leader for a guarded command. It stays in its process group while the work runs and while it
 * shuts down, so even a child reparented to init between polls still belongs to the anchored group.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { ProcessSignals } from "../Check/ProcessSignals.service.ts"
import type { ProcStat, ProcessSignal, ProcessState } from "../Check/ProcessTable.schema.ts"
import { ProcessIdentity, identityStateOf, isLiveIdentity, runOf } from "../Check/ProcessTable.schema.ts"
import type { ProcUnreadable } from "../Check/ProcessTable.service.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import { readingOf } from "./Guard.task.ts"
import type { SupervisorOrder } from "./Supervisor.schema.ts"
import { WorkStatus } from "./Supervisor.schema.ts"

const pollEvery = Duration.seconds(2)
const ownerMargin = Duration.seconds(5)

const stateOf = Effect.fnUntraced(function* (
  identity: ProcessIdentity
): Effect.fn.Return<ProcessState, never, ProcessTable> {
  const table = yield* ProcessTable
  const stat = yield* table.stat(identity.pid)
  const gone = yield* O.isNone(stat) ? table.gone(identity.pid) : Effect.succeed(false)
  return identityStateOf({ identity, stat, gone })
})

const sendToProcess = Effect.fnUntraced(function* (input: {
  readonly identity: ProcessIdentity
  readonly signal: ProcessSignal
  readonly outsideGroup?: number
}): Effect.fn.Return<boolean, never, ProcessTable | ProcessSignals> {
  const table = yield* ProcessTable
  const signals = yield* ProcessSignals
  const stat = yield* table.stat(input.identity.pid)
  if (!isLiveIdentity({ identity: input.identity, stat })) return false
  if (O.exists(stat, (row) => row.group === input.outsideGroup)) return false
  return yield* signals.toProcess({ pid: input.identity.pid, signal: input.signal })
})

/** A request to stop the run, and a later one to stop it at once. */
interface StopRequests {
  readonly stopped: Deferred.Deferred<void>
  readonly forced: Deferred.Deferred<void>
}

/**
 * The listener is in place before the work starts. An owner that disappears closes the control pipe as well. SIGUSR2,
 * which only the owner sends and only to this process (on a second Ctrl-C), ends the grace at once. It cannot be the
 * stop signal of a later stop: this process sends that one to its own group, itself included.
 */
const stopRequest = Effect.fnUntraced(function* (): Effect.fn.Return<StopRequests, never, Scope.Scope | Stdio.Stdio> {
  const stopped = yield* Deferred.make<void>()
  const forced = yield* Deferred.make<void>()
  const request = () => {
    Deferred.doneUnsafe(stopped, Effect.void)
  }
  const force = () => {
    Deferred.doneUnsafe(forced, Effect.void)
    Deferred.doneUnsafe(stopped, Effect.void)
  }
  // The owner can close its status pipe just before a final write. The write's EPIPE must not end the supervisor.
  const ignorePipe = () => {}
  yield* Effect.acquireRelease(
    Effect.sync(() => {
      Process.on("SIGINT", request)
      Process.on("SIGTERM", request)
      Process.on("SIGUSR2", force)
      Process.on("SIGPIPE", ignorePipe)
    }),
    () =>
      Effect.sync(() => {
        Process.off("SIGINT", request)
        Process.off("SIGTERM", request)
        Process.off("SIGUSR2", force)
        Process.off("SIGPIPE", ignorePipe)
      })
  )
  const stdio = yield* Stdio.Stdio
  yield* stdio.stdin.pipe(
    Stream.runHead,
    Effect.ignore({ log: "Warn", message: "Control pipe lost; stopping the guarded run" }),
    Effect.andThen(Deferred.succeed(stopped, undefined)),
    Effect.forkScoped
  )
  return { stopped, forced }
})

/** A write to the owner may fail after its death. The work's cleanup still needs to run. */
const report = Effect.fnUntraced(function* (
  status: ChildProcessSpawner.ExitStatus
): Effect.fn.Return<void, never, Stdio.Stdio> {
  const stdio = yield* Stdio.Stdio
  const value = Match.value(status).pipe(
    Match.tag("Signaled", ({ signal }) => signal),
    Match.tag("Exited", ({ code }) => code),
    Match.exhaustive
  )
  yield* WorkStatus.encodeUnknownEffect(value).pipe(
    Effect.flatMap((line) => Stream.make(line + "\n").pipe(Stream.run(stdio.stdout()))),
    Effect.ignore({ log: "Debug", message: "The workload's exit status could not be delivered to its owner" })
  )
})

interface GroupScan {
  readonly recorded: ReadonlyArray<ProcessIdentity>
  readonly rows: O.Option<ReadonlyArray<ProcStat>>
}

interface GroupPoll extends GroupScan {
  readonly other: ReadonlyArray<ProcessIdentity>
  readonly now: DateTime.Utc
  readonly finished: boolean
}

/** Keep the last identities across a failed listing. Only a successful listing can prove the group empty. */
const scanRun = Effect.fnUntraced(function* ({
  recorded,
  group
}: {
  readonly recorded: ReadonlyArray<ProcessIdentity>
  readonly group: number
}): Effect.fn.Return<GroupScan, never, ProcessTable> {
  const reading = yield* readingOf(recorded)
  if (O.isNone(reading)) return { recorded, rows: O.none<ReadonlyArray<ProcStat>>() }
  const { stats, provedGone } = reading.value
  const members = A.map(
    A.filter(stats, (row) => row.group === group && !row.zombie),
    ProcessIdentity.of
  )
  return {
    recorded: runOf({ stats, recorded: A.appendAll(recorded, members), provedGone, self: group }),
    rows: O.some(stats)
  }
})

const runIsEmpty = ({
  rows,
  other,
  group
}: {
  readonly rows: O.Option<ReadonlyArray<ProcStat>>
  readonly other: ReadonlyArray<ProcessIdentity>
  readonly group: number
}): boolean =>
  O.exists(
    rows,
    (stats) =>
      !A.some(
        stats,
        (row) =>
          row.pid !== group &&
          !row.zombie &&
          (row.group === group ||
            A.some(other, ({ pid, startTicks }) => pid === row.pid && startTicks === row.startTicks))
      )
  )

/** Give a live owner its grace period starting only after it accepts the launcher's stop signal. */
const ownerDeadline = Effect.fnUntraced(function* ({
  order,
  owner,
  until,
  now
}: {
  readonly order: SupervisorOrder
  readonly owner: ProcessState
  readonly until: O.Option<DateTime.Utc>
  readonly now: DateTime.Utc
}): Effect.fn.Return<O.Option<DateTime.Utc>, never, ProcessTable | ProcessSignals> {
  if (owner !== "Live" || O.isSome(until) || O.isNone(order.launcher)) return until
  const launcher = yield* stateOf(order.launcher.value)
  if (launcher !== "Dead") return until
  const accepted = yield* sendToProcess({ identity: order.owner, signal: "SIGTERM" })
  return accepted ? now.pipe(DateTime.addDuration(Duration.sum(order.grace, ownerMargin)), O.some) : until
})

const signalOutsideGroup = ({
  other,
  group,
  signal
}: {
  readonly other: ReadonlyArray<ProcessIdentity>
  readonly group: number
  readonly signal: ProcessSignal
}) =>
  Effect.forEach(other, (identity) => sendToProcess({ identity, signal, outsideGroup: group }), {
    concurrency: 1,
    discard: true
  })

const canLaunch = Effect.fnUntraced(function* ({
  order,
  stopped
}: {
  readonly order: SupervisorOrder
  readonly stopped: Deferred.Deferred<void>
}): Effect.fn.Return<boolean, never, ProcessTable | ProcessSignals> {
  if (yield* Deferred.isDone(stopped)) return false
  if ((yield* stateOf(order.owner)) !== "Live") return false
  if (O.isNone(order.launcher)) return true
  if ((yield* stateOf(order.launcher.value)) !== "Dead") return true
  yield* sendToProcess({ identity: order.owner, signal: "SIGTERM" })
  return false
})

type Completion = Deferred.Deferred<O.Option<ChildProcessSpawner.ExitStatus>>

const finishGroup = Effect.fnUntraced(function* ({
  group,
  other,
  finished,
  completed
}: {
  readonly group: number
  readonly other: ReadonlyArray<ProcessIdentity>
  readonly finished: boolean
  readonly completed: Completion
}): Effect.fn.Return<void, RepoError, ProcessTable | ProcessSignals | Stdio.Stdio> {
  const signals = yield* ProcessSignals
  yield* signalOutsideGroup({ other, group, signal: "SIGKILL" })
  if (finished) {
    const result = yield* Deferred.await(completed)
    if (O.isSome(result)) yield* report(result.value)
  }
  // The group leader is still this running process. This final signal also reaches unseen group members.
  if (yield* signals.toGroup({ group, signal: "SIGKILL" })) return
  return yield* RepoError.make({ path: "run guard", message: "The supervisor could not signal its own group." })
})

const shouldStop = ({
  state,
  requested,
  owner,
  ownerUntil
}: {
  readonly state: GroupPoll
  readonly requested: boolean
  readonly owner: ProcessState
  readonly ownerUntil: O.Option<DateTime.Utc>
}) => requested || state.finished || owner === "Dead" || O.exists(ownerUntil, DateTime.isLessThanOrEqualTo(state.now))

/**
 * On the first stop, signal the run and spend its grace period holding the same process group. A stop asked again
 * during the grace ends it at once: the group and every recorded process get SIGKILL.
 */
const holdGroup = Effect.fnUntraced(function* ({
  own,
  order,
  stopped,
  forced,
  completed
}: {
  readonly own: ProcessIdentity
  readonly order: SupervisorOrder
  readonly stopped: Deferred.Deferred<void>
  readonly forced: Deferred.Deferred<void>
  readonly completed: Completion
}): Effect.fn.Return<void, RepoError, ProcessTable | ProcessSignals | Stdio.Stdio> {
  const signals = yield* ProcessSignals
  const poll = Effect.fnUntraced(function* (
    recorded: ReadonlyArray<ProcessIdentity>
  ): Effect.fn.Return<GroupPoll, never, ProcessTable> {
    const scan = yield* scanRun({ recorded, group: own.pid })
    const other = A.filter(scan.recorded, (identity) => identity.pid !== own.pid)
    const now = yield* DateTime.now
    const finished = yield* Deferred.isDone(completed)
    return { ...scan, other, now, finished }
  })
  let state = yield* poll([own])
  let ownerUntil = O.none<DateTime.Utc>()
  for (;;) {
    const requested = yield* Deferred.isDone(stopped)
    const owner = yield* stateOf(order.owner)
    ownerUntil = yield* ownerDeadline({ order, owner, until: ownerUntil, now: state.now })
    if (shouldStop({ state, requested, owner, ownerUntil })) break
    yield* Effect.raceAllFirst([Effect.sleep(pollEvery), Deferred.await(stopped), Deferred.await(completed)])
    state = yield* poll(state.recorded)
  }
  yield* signalOutsideGroup({ other: state.other, group: own.pid, signal: order.signal })
  yield* signals.toGroup({ group: own.pid, signal: order.signal })
  const stopUntil = DateTime.addDuration(state.now, order.grace)
  while (DateTime.isLessThan(state.now, stopUntil)) {
    if (state.finished && runIsEmpty({ rows: state.rows, other: state.other, group: own.pid })) break
    if (yield* Deferred.isDone(forced)) break
    yield* Deferred.await(forced).pipe(Effect.timeoutOption(pollEvery))
    state = yield* poll(state.recorded)
  }
  yield* finishGroup({ group: own.pid, other: state.other, finished: state.finished, completed })
})

/**
 * Holds the guarded process group, starts the work and waits for completion, a stop request or loss of the owner.
 *
 * @category programs
 */
export const supervise = Effect.fn("Guard.supervise")(function* (input: {
  readonly order: SupervisorOrder
  readonly command: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<
  void,
  RepoError | ProcUnreadable | PlatformError.PlatformError | PlatformError.BadArgument,
  Scope.Scope | ProcessTable | ProcessSignals | Stdio.Stdio | ChildProcessSpawner.ChildProcessSpawner
> {
  const table = yield* ProcessTable
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const self = yield* table.self
  if (self.pid <= 1 || self.group !== self.pid || self.pid !== Process.pid)
    return yield* RepoError.make({ path: "run guard", message: "The supervisor must lead its own process group." })

  const { stopped, forced } = yield* stopRequest()
  if (!(yield* canLaunch({ order: input.order, stopped }))) return
  const own = ProcessIdentity.of(self)
  // The launcher's exec saved only the workload streams here. The child cannot inherit the private control channels.
  const work = yield* spawner.spawn(
    ChildProcess.make(input.command, input.args, {
      detached: false,
      stdin: 5,
      stdout: 6,
      stderr: "inherit",
      killSignal: input.order.signal,
      forceKillAfter: input.order.grace
    })
  )
  const completed = yield* Deferred.make<O.Option<ChildProcessSpawner.ExitStatus>>()
  yield* Deferred.complete(completed, Effect.option(work.exitStatus)).pipe(Effect.forkScoped)

  yield* holdGroup({ own, order: input.order, stopped, forced, completed })
})
