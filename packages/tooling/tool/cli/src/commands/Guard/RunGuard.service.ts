/**
 * The owner's side of a guarded run. On Linux, the supervisor owns the work's detached group before starting the
 * work and holds it through cleanup, even if this CLI is killed outright.
 *
 * **Details**
 *
 * The supervisor inherits the work's streams. It returns the actual exit code or signal over a private descriptor,
 * and the owner's scope can request cleanup over another descriptor. Neither operation targets a numeric PID.
 *
 * When this process was started by a `bun run` (`bun run check`, `bun run beep ci preflight HEAD`, a hook step's
 * `bun run --silent beep check …`), that launcher is the process a person usually kills. Its identity is stamped once,
 * when the layer is built, while it is proved this process's parent, and every guard's order names it: a guard that
 * finds it killed sends this process SIGTERM, which ends the run through its finalizers and starts nothing more.
 *
 * The `check`, `ci` and `pr` groups and the whole tree provide `RunGuard`: the steps and turbo runs of those groups
 * are guarded. A group that reaches `prePushProcess` or `checkRunIn` and does not provide it runs them unguarded.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { $I } from "../../internal/identity.ts"
import type { StopSignal } from "../Check/ProcessTable.schema.ts"
import { ProcessIdentity, argvOf, isBunRun } from "../Check/ProcessTable.schema.ts"
import type { ProcessTableShape } from "../Check/ProcessTable.service.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import { SupervisorOrder, WorkStatus } from "./Supervisor.schema.ts"

/**
 * What a run asks of its guard.
 *
 * @category services
 */
export interface RunGuardShape {
  /** Starts a detached owner for the group before launching the work in it. */
  readonly spawn: (input: {
    readonly child: ChildProcess.StandardCommand
    readonly command: string
    readonly signal: StopSignal
    readonly grace: Duration.Duration
  }) => Effect.Effect<
    ChildProcessSpawner.ChildProcessHandle,
    PlatformError.PlatformError | PlatformError.BadArgument,
    Scope.Scope
  >
}

/** The line said when a guard cannot watch its run. */
const unguardedLine = (input: { readonly command: string; readonly why: string }): string =>
  `the guard of ${input.command} ${input.why}: a kill -9 of this run now leaves it running`

/**
 * A signal this soon after a stop began is the same Ctrl-C: under `bun run` one press reaches this process twice, from
 * the terminal and from the launcher.
 */
const samePress = Duration.millis(750)

/** Said once when a person's Ctrl-C stops a run, while its tasks wind down. */
const stoppingLine = "Stopping: the running tasks are winding down. Press Ctrl-C again to stop them at once."

/**
 * A second Ctrl-C while the run stops sends the supervisor SIGUSR2: it ends its grace at once and kills its whole
 * group, the work's tasks included. The listener lives only as long as the wait.
 */
const stopAtOnce = (handle: ChildProcessSpawner.ChildProcessHandle) =>
  Effect.sleep(samePress).pipe(
    Effect.andThen(
      Effect.callback<void>((resume) => {
        const pressed = () => resume(Effect.void)
        Process.on("SIGINT", pressed)
        Process.on("SIGTERM", pressed)
        return Effect.sync(() => {
          Process.off("SIGINT", pressed)
          Process.off("SIGTERM", pressed)
        })
      })
    ),
    Effect.andThen(
      Effect.try({ try: () => Process.kill(handle.pid, "SIGUSR2"), catch: () => "The supervisor had already left" })
    ),
    Effect.ignore({ log: "Debug", message: "The supervisor had already left" }),
    Effect.andThen(
      Effect.ignore(handle.exitStatus, { log: "Warn", message: "Could not read the supervisor exit status" })
    )
  )

/**
 * Requests an orderly stop on the private pipe and waits for the supervisor to leave its group, so the terminal is
 * given back only once nothing of the run still writes to it. The wait runs in a fiber of its own: this is a
 * finalizer of an interrupted run, and a wait made interruptible here would end at once and leave the run writing
 * after the prompt. Its own time limit still holds, and a second Ctrl-C ends the run at once (`stopAtOnce`).
 */
const endSupervisor = Effect.fnUntraced(function* (input: {
  readonly handle: ChildProcessSpawner.ChildProcessHandle
  readonly grace: Duration.Duration
  readonly interrupted: boolean
  readonly sayStopping: Effect.Effect<void>
}): Effect.fn.Return<void> {
  const running = yield* Effect.orElseSucceed(input.handle.isRunning, () => false)
  if (!running) return
  if (input.interrupted) yield* input.sayStopping
  const orderly = Stream.make("stop\n").pipe(
    Stream.encodeText,
    Stream.run(input.handle.getInputFd(4)),
    Effect.ignore({ log: "Debug", message: "The supervisor control pipe had already closed" }),
    Effect.andThen(
      Effect.ignore(input.handle.exitStatus, { log: "Warn", message: "Could not read the supervisor exit status" })
    )
  )
  const waited = yield* Effect.raceFirst(orderly, stopAtOnce(input.handle)).pipe(
    Effect.timeoutOption(Duration.sum(input.grace, Duration.seconds(5))),
    Effect.forkDetach({ uninterruptible: false })
  )
  yield* Fiber.join(waited)
})

/**
 * The `bun run` that launched this process, as its identity, when one did: stamped only when a read proves it this
 * process's parent at that moment. Its stat is read before and after its command line, with the same start and not a
 * zombie, so the command line read is that process's; then this process's own stat is read again and must still name
 * it as parent, so it had not died in between. None on any other answer, or on a host with no `/proc`.
 */
const launcherOf = Effect.fnUntraced(function* (table: ProcessTableShape): Effect.fn.Return<O.Option<ProcessIdentity>> {
  if (Process.platform !== "linux") return O.none()
  const self = yield* Effect.option(table.self)
  if (O.isNone(self)) return O.none()
  const parent = self.value.ppid
  const before = yield* table.stat(parent)
  const line = yield* table.commandLine(parent)
  const after = yield* table.stat(parent)
  const again = yield* Effect.option(table.self)
  const launched = O.exists(line, (text) => isBunRun(argvOf(text)))
  const same = O.exists(before, (first) =>
    O.exists(
      after,
      (second) =>
        first.pid === parent &&
        second.pid === parent &&
        !first.zombie &&
        !second.zombie &&
        first.startTicks === second.startTicks &&
        second.startTicks <= self.value.startTicks
    )
  )
  const stillParent = O.exists(again, (stat) => stat.ppid === parent)
  return launched && same && stillParent ? O.map(after, ProcessIdentity.of) : O.none()
})

/**
 * The guard of a run, from the side of the run's own process.
 *
 * @category services
 */
export class RunGuard extends Context.Service<RunGuard, RunGuardShape>()($I.id("RunGuard")) {
  /**
   * A guard started as this CLI, under the runtime this process runs on.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<
    RunGuard,
    never,
    ProcessTable | ChildProcessSpawner.ChildProcessSpawner | Path.Path
  > = Layer.effect(
    RunGuard,
    Effect.gen(function* () {
      const table = yield* ProcessTable
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const path = yield* Path.Path
      // A host whose `/proc` cannot tell this process's own stat (another PID namespace, a `/proc` that hides it) has
      // no guard for any run: said once per process, not before every child.
      const unreadSaid = yield* Ref.make(false)
      // Several guarded runs may stop at one Ctrl-C (a check runs its longest laws beside the rest): said once.
      const stoppingSaid = yield* Ref.make(false)
      const sayStopping = Ref.getAndSet(stoppingSaid, true).pipe(
        Effect.flatMap((said) => (said ? Effect.void : Console.error(stoppingLine)))
      )
      // Stamped once, at the start: a launcher killed before the first guarded child (during a preflight's clone or
      // install) is still found dead by that child's guard, though this process has by then a new parent.
      const launcher = yield* launcherOf(table)

      const spawn: RunGuardShape["spawn"] = Effect.fn("RunGuard.spawn")(function* (
        input: Parameters<RunGuardShape["spawn"]>[0]
      ): Effect.fn.Return<
        ChildProcessSpawner.ChildProcessHandle,
        PlatformError.PlatformError | PlatformError.BadArgument,
        Scope.Scope
      > {
        if (Process.platform !== "linux") return yield* spawner.spawn(input.child)
        const self = yield* Effect.option(table.self)
        if (O.isNone(self)) {
          const said = yield* Ref.getAndSet(unreadSaid, true)
          if (!said)
            yield* Console.error(
              unguardedLine({ command: input.command, why: "could not start: this process's own stat is unreadable" })
            )
          return yield* spawner.spawn(input.child)
        }
        const request = yield* SupervisorOrder.makeEffect({
          owner: ProcessIdentity.of(self.value),
          launcher,
          signal: input.signal,
          grace: input.grace
        }).pipe(
          Effect.mapError((cause) => PlatformError.badArgument({ module: "ChildProcess", method: "spawn", cause }))
        )
        const encoded = yield* SupervisorOrder.FromJson.encodeEffect(request).pipe(
          Effect.mapError((cause) => PlatformError.badArgument({ module: "ChildProcess", method: "spawn", cause }))
        )
        const entry = yield* path.fromFileUrl(new URL("./bin.main.ts", import.meta.url))
        const handle = yield* Effect.acquireRelease(
          spawner
            .spawn(
              ChildProcess.make(
                "/bin/sh",
                [
                  "-c",
                  // Save the workload streams on 5 and 6, then give Bun its private pipes on standard input and output.
                  // exec preserves the group leader and passes each argument verbatim.
                  'exec "$@" 5<&0 6>&1 0<&4 1>&3 3>&- 4<&-',
                  "beep-run-guard",
                  Process.execPath,
                  "--smol",
                  entry,
                  encoded,
                  input.child.command,
                  ...input.child.args
                ],
                {
                  ...input.child.options,
                  detached: true,
                  additionalFds: { fd3: { type: "output" }, fd4: { type: "input" } }
                }
              )
            )
            .pipe(Effect.tap((handle) => handle.unref)),
          (handle, exit) =>
            endSupervisor({ handle, grace: input.grace, interrupted: Exit.hasInterrupts(exit), sayStopping })
        )
        const exitStatus = yield* Effect.cached(
          Effect.all(
            [handle.getOutputFd(3).pipe(Stream.decodeText(), Stream.splitLines, Stream.runHead), handle.exitStatus],
            { concurrency: "unbounded" }
          ).pipe(
            Effect.flatMap(([message, outcome]) => {
              const result = message.pipe(O.flatMap(WorkStatus.decodeOption), O.map(WorkStatus.exitStatus))
              return Match.value(outcome).pipe(
                Match.tag("Exited", ({ code }) =>
                  code !== 0
                    ? Effect.succeed(outcome)
                    : Effect.fail(
                        PlatformError.badArgument({
                          module: "ChildProcess",
                          method: "exitCode",
                          description: "The run supervisor exited without completing group cleanup"
                        })
                      )
                ),
                Match.tag("Signaled", ({ signal }) =>
                  Effect.succeed(signal === "SIGKILL" ? O.getOrElse(result, () => outcome) : outcome)
                ),
                Match.exhaustive
              )
            })
          )
        )
        const exitCode = exitStatus.pipe(
          Effect.flatMap(
            Match.type<ChildProcessSpawner.ExitStatus>().pipe(
              Match.tag("Exited", ({ code }) => Effect.succeed(code)),
              Match.tag("Signaled", ({ signal }) =>
                Effect.fail(
                  PlatformError.badArgument({ module: "ChildProcess", method: "exitCode", description: signal })
                )
              ),
              Match.exhaustive
            )
          )
        )
        return ChildProcessSpawner.makeHandle({ ...handle, exitStatus, exitCode })
      })
      return RunGuard.of({ spawn })
    })
  )
}
