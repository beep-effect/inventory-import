/**
 * The owner's side of a guarded run. On Linux, the supervisor owns the work's detached group before starting the
 * work and holds it through cleanup, even if this CLI is killed outright.
 *
 * **Details**
 *
 * The supervisor inherits the work's streams. It returns the actual exit code or signal over a private descriptor,
 * and the owner's scope can request cleanup over another descriptor. Neither operation targets a numeric PID.
 * The legacy observer uses its own group and no terminal streams.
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

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { $I } from "../../internal/identity.ts"
import type { StopSignal } from "../Check/ProcessTable.schema.ts"
import { ProcessIdentity, argvOf, isBunRun } from "../Check/ProcessTable.schema.ts"
import type { ProcessTableShape } from "../Check/ProcessTable.service.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import { GuardOrder, guardWordsOf } from "./RunGuard.schema.ts"
import { SupervisorOrder, WorkStatus, workExitStatus } from "./Supervisor.schema.ts"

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
  /**
   * Starts a guard over the child `target` (which leads its own group) in the scope given: one process of this CLI
   * that ends the child's run if this process is killed outright. Never fails: when the guard cannot start, or ends
   * early with a failure, it says so on standard error in one line and the run goes on unguarded; a `/proc` that cannot
   * read this process's own stat is said once per process, and a host with no `/proc` (not Linux) is said nothing. A
   * `target` that is not this process's own running child gets no guard. The guard also watches the `bun run` that
   * launched this process, when the layer found one: if it is killed, the guard sends this process SIGTERM.
   */
  readonly watch: (input: {
    readonly target: number
    readonly command: string
    readonly signal: StopSignal
    readonly grace: Duration.Duration
  }) => Effect.Effect<void, never, Scope.Scope>
}

/** The variables a guard is given: only where its tools are and its home, never the hook's. */
const guardEnvironment = Config.all({
  HOME: Config.option(Config.String("HOME")),
  PATH: Config.option(Config.String("PATH"))
})

/** The line said when a guard cannot watch its run. */
const unguardedLine = (input: { readonly command: string; readonly why: string }): string =>
  `the guard of ${input.command} ${input.why}: a kill -9 of this run now leaves it running`

/** Why a guard that ended on its own stopped early, or none when it ended well (status 0). */
const endedEarlyOf = (status: ChildProcessSpawner.ExitStatus): O.Option<string> =>
  Match.value(status).pipe(
    Match.tag("Signaled", ({ signal }) => O.some(`ended early (signal ${signal})`)),
    Match.tag("Exited", ({ code }) => (code === 0 ? O.none<string>() : O.some(`ended early (status ${code})`))),
    Match.exhaustive
  )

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

/** Ends a guard that still runs; one that has exited is never signalled, since its pid may already be another's. */
const endGuard = (handle: ChildProcessSpawner.ChildProcessHandle): Effect.Effect<void> =>
  handle.isRunning.pipe(
    Effect.flatMap((running) =>
      running ? handle.kill({ killSignal: "SIGTERM", forceKillAfter: Duration.seconds(2) }) : Effect.void
    ),
    Effect.ignore({ log: "Debug", message: "a guard could not be sent SIGTERM; it stops once the run it guards ends" })
  )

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
      // Stamped once, at the start: a launcher killed before the first guarded child (during a preflight's clone or
      // install) is still found dead by that child's guard, though this process has by then a new parent.
      const launcher = yield* launcherOf(table)

      /** Spawns the guard of `order` in the scope given and waits for it; says so when it ends early with a failure. */
      const spawnAndWait = Effect.fnUntraced(function* (input: {
        readonly order: GuardOrder
        readonly command: string
        readonly env: Record<string, string | undefined>
      }): Effect.fn.Return<void, PlatformError.PlatformError | PlatformError.BadArgument, Scope.Scope> {
        const entry = yield* path.fromFileUrl(new URL("./bin.main.ts", import.meta.url))
        const handle = yield* spawner.spawn(
          ChildProcess.make(Process.execPath, ["--smol", entry, ...guardWordsOf(input.order)], {
            // Never a folder of the run's: the leftovers' check asks which processes work inside an old folder.
            cwd: "/",
            stdin: "ignore",
            stdout: "ignore",
            stderr: "pipe",
            // Its own process group, so a signal to this process's group never reaches it.
            detached: true,
            env: input.env,
            extendEnv: false
          })
        )
        // The handle it gives back would re-ref the guard; it is never used.
        const [status, stderr] = yield* handle.unref.pipe(
          Effect.andThen(
            Effect.all([handle.exitStatus, handle.stderr.pipe(Stream.decodeText(), Stream.mkString)], {
              concurrency: "unbounded"
            })
          ),
          Effect.onInterrupt(() => endGuard(handle))
        )
        const early = endedEarlyOf(status)
        if (O.isSome(early)) {
          const diagnostic = Str.trim(stderr)
          yield* Console.error(
            Str.isNonEmpty(diagnostic)
              ? `the guard of ${input.command}: ${diagnostic}`
              : unguardedLine({ command: input.command, why: early.value })
          )
        }
      })

      /** The guard of `order`, from its start to its end; says so when it cannot start or ends early. */
      const keepWatching = (input: {
        readonly order: GuardOrder
        readonly command: string
        readonly env: Record<string, string | undefined>
      }): Effect.Effect<void> =>
        Effect.scoped(spawnAndWait(input)).pipe(
          Effect.catch((cause) =>
            Console.error(unguardedLine({ command: input.command, why: `could not run (${Formatter.format(cause)})` }))
          )
        )

      const watch: RunGuardShape["watch"] = Effect.fn("RunGuard.watch")(function* (input: {
        readonly target: number
        readonly command: string
        readonly signal: StopSignal
        readonly grace: Duration.Duration
      }): Effect.fn.Return<void, never, Scope.Scope> {
        // A host with no `/proc` has no guard: nothing is said, as every other reader of `/proc` says nothing there.
        if (Process.platform !== "linux") return
        const self = yield* Effect.option(table.self)
        if (O.isNone(self)) {
          const said = yield* Ref.getAndSet(unreadSaid, true)
          if (!said)
            yield* Console.error(
              unguardedLine({ command: input.command, why: "could not start: this process's own stat is unreadable" })
            )
          return
        }
        // Only this process's own running child is stamped: one that already ended (a fast step) needs no guard.
        const found = yield* table.stat(input.target)
        const child = O.filter(
          found,
          (stat) =>
            stat.pid === input.target &&
            stat.ppid === self.value.pid &&
            stat.startTicks >= self.value.startTicks &&
            !stat.zombie
        )
        if (O.isNone(child)) return
        if (child.value.group !== child.value.pid) {
          yield* Console.error(
            unguardedLine({ command: input.command, why: "could not start: the child does not lead its group" })
          )
          return
        }
        const order = GuardOrder.make({
          owner: ProcessIdentity.of(self.value),
          launcher,
          target: ProcessIdentity.of(child.value),
          signal: input.signal,
          grace: input.grace
        })
        const variables = yield* Effect.orElseSucceed(guardEnvironment, () => ({
          HOME: O.none<string>(),
          PATH: O.none<string>()
        }))
        const env = { HOME: O.getOrUndefined(variables.HOME), PATH: O.getOrUndefined(variables.PATH) }
        const scope = yield* Effect.scope
        yield* keepWatching({ order, command: input.command, env }).pipe(Effect.forkIn(scope))
      })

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
        const request = SupervisorOrder.make({
          owner: ProcessIdentity.of(self.value),
          launcher,
          signal: input.signal,
          grace: input.grace
        })
        const encoded = yield* S.encodeEffect(SupervisorOrder)(request).pipe(
          Effect.mapError((cause) => PlatformError.badArgument({ module: "ChildProcess", method: "spawn", cause }))
        )
        const entry = yield* path.fromFileUrl(new URL("./bin.main.ts", import.meta.url))
        const handle = yield* Effect.acquireRelease(
          spawner
            .spawn(
              ChildProcess.make(
                Process.execPath,
                ["--smol", entry, encoded, input.child.command, ...input.child.args],
                {
                  ...input.child.options,
                  detached: true,
                  additionalFds: { fd3: { type: "output" }, fd4: { type: "input" } }
                }
              )
            )
            .pipe(Effect.tap((handle) => handle.unref)),
          (handle) =>
            Stream.make("stop\n").pipe(
              Stream.encodeText,
              Stream.run(handle.getInputFd(4)),
              Effect.ignore,
              Effect.andThen(Effect.ignore(handle.exitStatus)),
              Effect.timeoutOption(Duration.sum(input.grace, Duration.seconds(5)))
            )
        )
        const exitStatus = yield* Effect.cached(
          Effect.all(
            [handle.getOutputFd(3).pipe(Stream.decodeText(), Stream.splitLines, Stream.runHead), handle.exitStatus],
            { concurrency: "unbounded" }
          ).pipe(
            Effect.flatMap(([message, outcome]) => {
              const result = message.pipe(O.flatMap(S.decodeOption(WorkStatus)), O.map(workExitStatus))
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
      return RunGuard.of({ spawn, watch })
    })
  )
}
