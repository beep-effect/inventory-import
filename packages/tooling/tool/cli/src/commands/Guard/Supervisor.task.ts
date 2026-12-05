/**
 * The detached group leader for a guarded command. It stays in its process group while the work runs and while it
 * shuts down, so even a child reparented to init between polls still belongs to the anchored group.
 *
 * @packageDocumentation
 */

import * as Fs from "node:fs"
import * as Process from "node:process"

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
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

/** A byte or EOF is a stop request. Retry when the child end of the control socket is nonblocking. */
const readControl = Effect.callback<boolean, RepoError>((resume) => {
  Fs.read(4, new Uint8Array(1), 0, 1, null, (error) => {
    if (error === null) resume(Effect.succeed(true))
    else if (error.code === "EAGAIN" || error.code === "EWOULDBLOCK" || error.code === "EINTR")
      resume(Effect.succeed(false))
    else
      resume(
        Effect.fail(RepoError.make({ path: "run guard", message: "Could not read the supervisor's control pipe." }))
      )
  })
})

/** The listener is in place before the work starts. An owner that disappears closes the control pipe as well. */
const stopRequest = Effect.fnUntraced(function* (): Effect.fn.Return<Deferred.Deferred<void>, never, Scope.Scope> {
  const stopped = yield* Deferred.make<void>()
  const request = () => {
    Deferred.doneUnsafe(stopped, Effect.void)
  }
  // The owner can close its status pipe just before a final write. The write's EPIPE must not end the supervisor.
  const ignorePipe = () => {}
  yield* Effect.acquireRelease(
    Effect.sync(() => {
      Process.on("SIGINT", request)
      Process.on("SIGTERM", request)
      Process.on("SIGPIPE", ignorePipe)
    }),
    () =>
      Effect.sync(() => {
        Process.off("SIGINT", request)
        Process.off("SIGTERM", request)
        Process.off("SIGPIPE", ignorePipe)
      })
  )
  yield* Effect.gen(function* () {
    while (!(yield* readControl)) yield* Effect.sleep(Duration.millis(100))
    yield* Deferred.succeed(stopped, undefined)
  }).pipe(Effect.ignore, Effect.forkScoped)
  return stopped
})

/** A write to the owner may fail after its death. The work's cleanup still needs to run. */
const report = (status: ChildProcessSpawner.ExitStatus): Effect.Effect<void> =>
  Effect.try(() =>
    Fs.writeSync(
      3,
      `${S.encodeSync(WorkStatus)(
        Match.value(status).pipe(
          Match.tag("Signaled", ({ signal }) => signal),
          Match.tag("Exited", ({ code }) => code),
          Match.exhaustive
        )
      )}\n`
    )
  ).pipe(Effect.ignore)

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
  Scope.Scope | ProcessTable | ProcessSignals | ChildProcessSpawner.ChildProcessSpawner
> {
  const table = yield* ProcessTable
  const signals = yield* ProcessSignals
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const self = yield* table.self
  if (self.pid <= 1 || self.group !== self.pid || self.pid !== Process.pid)
    return yield* RepoError.make({ path: "run guard", message: "The supervisor must lead its own process group." })

  const stopped = yield* stopRequest()
  if (yield* Deferred.isDone(stopped)) return
  if ((yield* stateOf(input.order.owner)) !== "Live") return
  if (O.isSome(input.order.launcher) && (yield* stateOf(input.order.launcher.value)) === "Dead") {
    yield* sendToProcess({ identity: input.order.owner, signal: "SIGTERM" })
    return
  }
  const own = ProcessIdentity.of(self)
  const work = yield* Effect.acquireUseRelease(
    Effect.try({
      try: () => Fs.openSync("/dev/null", "r+"),
      catch: () => RepoError.make({ path: "/dev/null", message: "Could not isolate the supervisor's private pipes." })
    }),
    (discard) =>
      spawner.spawn(
        ChildProcess.make(input.command, input.args, {
          detached: false,
          stdin: "inherit",
          stdout: "inherit",
          stderr: "inherit",
          additionalFds: { fd3: discard, fd4: discard },
          killSignal: input.order.signal,
          forceKillAfter: input.order.grace
        })
      ),
    (discard) => Effect.try(() => Fs.closeSync(discard)).pipe(Effect.ignore)
  )
  const completed = yield* Deferred.make<O.Option<ChildProcessSpawner.ExitStatus>>()
  yield* Deferred.complete(completed, Effect.option(work.exitStatus)).pipe(Effect.forkScoped)

  let recorded: ReadonlyArray<ProcessIdentity> = [own]
  let stopUntil = O.none<DateTime.Utc>()
  let ownerUntil = O.none<DateTime.Utc>()
  for (;;) {
    const reading = yield* readingOf(recorded)
    const rows: ReadonlyArray<ProcStat> = O.getOrElse(
      O.map(reading, ({ stats }) => stats),
      () => []
    )
    if (O.isSome(reading)) {
      const members = A.map(
        A.filter(rows, (row) => row.group === self.pid && !row.zombie),
        ProcessIdentity.of
      )
      recorded = runOf({
        stats: rows,
        recorded: A.appendAll(recorded, members),
        provedGone: reading.value.provedGone,
        self: self.pid
      })
    }
    const other = A.filter(recorded, (identity) => identity.pid !== self.pid)
    const now = yield* DateTime.now
    const finished = yield* Deferred.isDone(completed)

    if (O.isNone(stopUntil)) {
      const requested = yield* Deferred.isDone(stopped)
      const owner = yield* stateOf(input.order.owner)
      if (owner === "Live" && O.isNone(ownerUntil) && O.isSome(input.order.launcher)) {
        const launcher = yield* stateOf(input.order.launcher.value)
        if (launcher === "Dead" && (yield* sendToProcess({ identity: input.order.owner, signal: "SIGTERM" })))
          ownerUntil = O.some(DateTime.addDuration(now, Duration.sum(input.order.grace, ownerMargin)))
      }
      if (requested || finished || owner === "Dead" || O.exists(ownerUntil, DateTime.isLessThanOrEqualTo(now))) {
        yield* Effect.forEach(
          other,
          (identity) => sendToProcess({ identity, signal: input.order.signal, outsideGroup: self.pid }),
          { concurrency: 1, discard: true }
        )
        yield* signals.toGroup({ group: self.pid, signal: input.order.signal })
        stopUntil = O.some(DateTime.addDuration(now, input.order.grace))
      }
    }

    if (O.isSome(stopUntil)) {
      const live = A.some(
        rows,
        (row) =>
          row.pid !== self.pid &&
          !row.zombie &&
          (row.group === self.pid ||
            A.some(other, ({ pid, startTicks }) => pid === row.pid && startTicks === row.startTicks))
      )
      if (DateTime.isGreaterThanOrEqualTo(now, stopUntil.value) || (finished && O.isSome(reading) && !live)) {
        yield* Effect.forEach(
          other,
          (identity) => sendToProcess({ identity, signal: "SIGKILL", outsideGroup: self.pid }),
          { concurrency: 1, discard: true }
        )
        if (finished) {
          const result = yield* Deferred.await(completed)
          if (O.isSome(result)) yield* report(result.value)
        }
        // The group leader is still this running process. This final signal also reaches unseen group members.
        if (yield* signals.toGroup({ group: self.pid, signal: "SIGKILL" })) return
        return yield* RepoError.make({ path: "run guard", message: "The supervisor could not signal its own group." })
      }
      yield* Effect.sleep(pollEvery)
    } else {
      yield* Effect.raceAllFirst([Effect.sleep(pollEvery), Deferred.await(stopped), Deferred.await(completed)])
    }
  }
})
