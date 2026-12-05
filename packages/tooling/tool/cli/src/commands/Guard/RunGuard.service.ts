/**
 * The owner's side of a guard: started beside a child that a run must not outlive, one process of this CLI that ends
 * the child's run if this process is killed outright (`kill -9`), which runs no finalizer of its own.
 *
 * **Details**
 *
 * The guard is its own process group, with no standard input or output and only `HOME` and `PATH` of this process's
 * variables, so a signal to this process's group, its terminal closing, or the hook's variables never reach it. Its
 * handle is unref'd at once: the spawner then never signals it on release or after its exit, so no signal reaches a
 * pid it has given up. When the scope it was started in closes, the guard is sent SIGTERM while it still runs, so a
 * run that ends normally leaves no guard.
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
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { $I } from "../../internal/identity.ts"
import type { StopSignal } from "../Check/ProcessTable.schema.ts"
import { ProcessIdentity } from "../Check/ProcessTable.schema.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import { GuardOrder, guardWordsOf } from "./RunGuard.schema.ts"

/**
 * What a run asks of its guard.
 *
 * @category services
 */
export interface RunGuardShape {
  /**
   * Starts a guard over the child `target` (which leads its own group) in the scope given: one process of this CLI
   * that ends the child's run if this process is killed outright. Never fails: when the guard cannot start, or ends
   * early with a failure, it says so on standard error in one line and the run goes on unguarded. A `target` that is
   * not this process's own running child gets no guard.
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

      /** Spawns the guard of `order` in the scope given and waits for it; says so when it ends early with a failure. */
      const spawnAndWait = Effect.fnUntraced(function* (input: {
        readonly order: GuardOrder
        readonly command: string
        readonly env: Record<string, string | undefined>
      }): Effect.fn.Return<void, PlatformError.PlatformError | PlatformError.BadArgument, Scope.Scope> {
        const entry = yield* path.fromFileUrl(new URL("../../bin.main.ts", import.meta.url))
        const handle = yield* spawner.spawn(
          ChildProcess.make(Process.execPath, ["--smol", entry, ...guardWordsOf(input.order)], {
            // Never a folder of the run's: the leftovers' check asks which processes work inside an old folder.
            cwd: "/",
            stdin: "ignore",
            stdout: "ignore",
            stderr: "ignore",
            env: input.env,
            extendEnv: false
          })
        )
        yield* handle.unref
        const code = yield* handle.exitCode.pipe(Effect.onInterrupt(() => endGuard(handle)))
        if (code !== 0)
          yield* Console.error(unguardedLine({ command: input.command, why: `ended early (status ${code})` }))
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
        const self = yield* Effect.option(table.self)
        if (O.isNone(self))
          return yield* Console.error(
            unguardedLine({ command: input.command, why: "could not start: this process's own stat is unreadable" })
          )
        // Only this process's own running child is stamped: one that already ended (a fast step) needs no guard.
        const found = yield* table.stat(input.target)
        const child = O.filter(found, (stat) => stat.ppid === self.value.pid && !stat.zombie)
        if (O.isNone(child)) return
        const order = GuardOrder.make({
          owner: ProcessIdentity.of(self.value),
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

      return RunGuard.of({ watch })
    })
  )
}
