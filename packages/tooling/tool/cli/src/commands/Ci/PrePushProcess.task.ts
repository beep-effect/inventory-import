/**
 * Processes for publication checks. Git's hook environment belongs to the caller's worktree, so subprocesses
 * start with a small environment that carries tools and terminal settings without carrying Git's index or providers.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { RunGuard } from "../Guard/RunGuard.service.ts"

const toolEnvironment = Config.all({
  PATH: Config.option(Config.String("PATH")),
  HOME: Config.option(Config.String("HOME")),
  LANG: Config.option(Config.String("LANG")),
  LC_ALL: Config.option(Config.String("LC_ALL")),
  TMPDIR: Config.option(Config.String("TMPDIR")),
  XDG_CACHE_HOME: Config.option(Config.String("XDG_CACHE_HOME")),
  JAVA_HOME: Config.option(Config.String("JAVA_HOME")),
  CHROME_PATH: Config.option(Config.String("CHROME_PATH"))
})

/**
 * How long a step has to stop after SIGTERM before its whole process group gets SIGKILL. A step that runs a check
 * gives its own turbo 20 seconds and then SIGKILL (`CheckRunner.task.ts`), so this is longer than that, with room for
 * the step's own finalizers after turbo's.
 */
const stepGrace = Duration.seconds(40)

/**
 * The terminal output and exit status of a local publication process.
 *
 * @category models
 */
export interface PrePushProcessResult {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}

/**
 * A command that captures its output or streams it to the push terminal.
 *
 * **Details**
 *
 * A call that says `guarded` is a step's work (turbo, Vitest, a browser journey, wrangler, fallow): where `RunGuard` is
 * given, a guard ends it if the push is killed outright. A short helper whose answer the hook reads at once (`git`,
 * `du`, `find`, `--version`) is not guarded.
 *
 * @category programs
 */
export const prePushProcess = Effect.fn("PrePush.process")(function* (call: {
  readonly cwd: string
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly env?: Readonly<Record<string, string | undefined>> | undefined
  readonly live?: boolean
  readonly guarded?: boolean
}): Effect.fn.Return<PrePushProcessResult, RepoError | Config.ConfigError, ChildProcessSpawner.ChildProcessSpawner> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const environment = yield* toolEnvironment
  const live = call.live === true
  const workstation = {
    PATH: O.getOrUndefined(environment.PATH),
    HOME: O.getOrUndefined(environment.HOME),
    LANG: O.getOrUndefined(environment.LANG),
    LC_ALL: O.getOrUndefined(environment.LC_ALL),
    TMPDIR: O.getOrUndefined(environment.TMPDIR),
    XDG_CACHE_HOME: O.getOrUndefined(
      O.orElse(environment.XDG_CACHE_HOME, () => O.map(environment.HOME, (home) => `${home}/.cache`))
    ),
    JAVA_HOME: O.getOrUndefined(environment.JAVA_HOME),
    CHROME_PATH: O.getOrUndefined(environment.CHROME_PATH),
    NO_COLOR: "1",
    FORCE_COLOR: "0",
    CI: "true",
    TURBO_CACHE: "local:rw",
    ALCHEMY_TELEMETRY_DISABLED: "1",
    FALLOW_TELEMETRY_DISABLED: "1"
  }
  return yield* Effect.scoped(
    Effect.gen(function* () {
      // The child's scope closes before its guard's: the child's stop and grace run while the guard still sees a live
      // owner, and only then is the guard ended.
      const scope = yield* Effect.scope
      const pair = yield* Scope.fork(scope, "sequential")
      const guardScope = yield* Scope.fork(pair)
      const childScope = yield* Scope.fork(pair)
      const handle = yield* spawner
        .spawn(
          ChildProcess.make(call.command, call.args, {
            cwd: call.cwd,
            env: { ...workstation, ...call.env },
            extendEnv: false,
            stdin: "ignore",
            stdout: live ? "inherit" : "pipe",
            stderr: live ? "inherit" : "pipe",
            // The child leads its own process group; an interrupted push sends the group SIGTERM, then SIGKILL after
            // the grace, and a guarded call's guard does the same if this process is killed outright.
            killSignal: "SIGTERM",
            forceKillAfter: stepGrace
          })
        )
        .pipe(Scope.provide(childScope))
      const guard = call.guarded === true ? yield* Effect.serviceOption(RunGuard) : O.none()
      // The guard is named by the whole call, since every step's command is `bun`.
      if (O.isSome(guard))
        yield* guard.value
          .watch({
            target: handle.pid,
            command: A.join([call.command, ...call.args], " "),
            signal: "SIGTERM",
            grace: stepGrace
          })
          .pipe(Scope.provide(guardScope))
      const [code, stdout, stderr] = yield* Effect.all(
        [
          handle.exitCode,
          live ? Effect.succeed("") : handle.stdout.pipe(Stream.decodeText(), Stream.mkString),
          live ? Effect.succeed("") : handle.stderr.pipe(Stream.decodeText(), Stream.mkString)
        ],
        { concurrency: "unbounded" }
      )
      return { code: Number(code), stdout: Str.trim(stdout), stderr: Str.trim(stderr) }
    })
  ).pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path: call.command, message: `Cannot run ${call.command}: ${Formatter.format(cause)}` })
    )
  )
})

/**
 * Captures successful commands and names the failed step with Git's exit and diagnostic.
 *
 * @category programs
 */
export const mustPrePushProcess = Effect.fn("PrePush.must")(function* (
  call: Parameters<typeof prePushProcess>[0]
): Effect.fn.Return<string, RepoError | Config.ConfigError, ChildProcessSpawner.ChildProcessSpawner> {
  const answer = yield* prePushProcess(call)
  if (answer.code !== 0)
    return yield* RepoError.make({
      path: call.cwd,
      message: `${call.command} ${call.args[0] ?? ""} exited ${answer.code}. ${answer.stderr || answer.stdout}`
    })
  return answer.stdout
})
