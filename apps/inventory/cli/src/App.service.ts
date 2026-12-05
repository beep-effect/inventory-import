/**
 * The app as its commands see it: its root folder, a file of an installed package, and the tools a
 * command runs, either read to the end or attached to the terminal. Every command reaches the tree and its tools
 * through this one service, so a test can point it at a folder it wrote.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Invariant } from "@inventory/kernel/Invariant"

import { $I } from "../../src/internal/identity.ts"
import { CommandFailed, ToolUnstarted } from "./Cli.errors.ts"

/** A tool to run: the program, its arguments, and the variables it gets beside the process's own. */
export interface ToolRun {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly env: Readonly<Record<string, string | Redacted.Redacted<string>>>
}

/** A tool left running: what it says on both of its streams, as text in the order it said it, and how it ends. */
export interface Running {
  /** Its standard output and standard error together, each piece as it comes. */
  readonly said: Stream.Stream<string>
  /** Its exit code, once it has ended. */
  readonly exited: Effect.Effect<number>
}

/** What a tool read to the end said: its two streams as text, and its exit code. */
export interface ToolAnswer {
  readonly stdout: string
  readonly stderr: string
  readonly code: number
}

/**
 * The app's folder and its tools.
 *
 * @category services
 */
export interface AppShape {
  /** Absolute path to the inventory app's root folder. */
  readonly dir: string
  /** A path inside the app's folder. */
  readonly file: (...segments: ReadonlyArray<string>) => string
  /** A file inside an installed package: the nearest `node_modules` up from the app (the workspace root's, hoisted). */
  readonly installed: (path: string) => Effect.Effect<string, CommandFailed>
  /** Runs a tool in the app's folder with nothing on its standard input, and reads both its streams to the end. */
  readonly capture: (tool: ToolRun) => Effect.Effect<ToolAnswer, ToolUnstarted>
  /** Runs a tool in the app's folder on the terminal's own streams, and waits for its exit code. */
  readonly attach: (tool: ToolRun) => Effect.Effect<number, ToolUnstarted>
  /**
   * Starts a tool in the app's folder with both its streams written to the file `log`, and leaves it running for as
   * long as the scope lasts: it is stopped when the scope closes.
   */
  readonly started: (input: {
    readonly tool: ToolRun
    readonly log: string
  }) => Effect.Effect<void, ToolUnstarted, Scope.Scope>
  /**
   * Starts a tool in the app's folder in a process group of its own and gives what it says as it says it. It runs for
   * as long as the scope lasts: when the scope closes, the group (the tool and whatever it started) is stopped.
   */
  readonly running: (tool: ToolRun) => Effect.Effect<Running, ToolUnstarted, Scope.Scope>
  /** Whether a file or folder is there; one that cannot be read counts as not there. */
  readonly exists: (path: string) => Effect.Effect<boolean>
  /** Writes text to standard error as it is, with no line break added; a write the platform refuses fails the command. */
  readonly writeErr: (text: string) => Effect.Effect<void, CommandFailed>
}

/** Resolves the app root relative to this module, independently of the working directory. */
const here = Effect.gen(function* () {
  const path = yield* Path.Path
  // This module's own address is a file's: it cannot fail.
  const dir = yield* path
    .fromFileUrl(new URL("../../", import.meta.url))
    .pipe(
      Effect.catchTag("BadArgument", () =>
        Effect.die(Invariant.make({ message: "The CLI's own module address is not a file's" }))
      )
    )
  return path.resolve(dir)
})

/** Why a tool could not be started, from the platform's error. */
const unstarted = (tool: ToolRun) => (cause: { readonly message: string }) =>
  ToolUnstarted.make({ tool: tool.command, reason: cause.message })

const make = Effect.fnUntraced(function* (
  root: string
): Effect.fn.Return<
  AppShape,
  never,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Stdio.Stdio
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const stdio = yield* Stdio.Stdio

  const dir: AppShape["dir"] = root
  const file: AppShape["file"] = (...segments) => path.join(root, ...segments)

  const installed: AppShape["installed"] = (inPackage) => {
    const upFrom: (from: string) => Effect.Effect<string, CommandFailed> = Effect.fnUntraced(function* (
      from: string
    ): Effect.fn.Return<string, CommandFailed> {
      const candidate = path.join(from, "node_modules", inPackage)
      if (yield* fs.exists(candidate).pipe(Effect.orElseSucceed(() => false))) return candidate
      if (path.dirname(from) === from) {
        return yield* CommandFailed.make({
          message: `${inPackage} is not installed: run \`bun install\` at the repository root.`
        })
      }
      return yield* upFrom(path.dirname(from))
    })
    return upFrom(root)
  }

  const options = (tool: ToolRun) => ({
    cwd: root,
    env: R.map(tool.env, (value) => (typeof value === "string" ? value : Redacted.value(value))),
    extendEnv: true,
    // In the terminal's process group, as `spawnSync` and `spawn` start a child: Ctrl-C reaches it directly.
    detached: false
  })

  /** The tool started with these streams, for as long as the scope lasts. */
  const spawned = (input: {
    readonly tool: ToolRun
    // literal-case: property names on the referenced type.
    readonly streams: Pick<ChildProcess.CommandOptions, "stdin" | "stdout" | "stderr" | "detached" | "forceKillAfter">
  }) =>
    spawner
      .spawn(ChildProcess.make(input.tool.command, input.tool.args, { ...options(input.tool), ...input.streams }))
      .pipe(Effect.mapError(unstarted(input.tool)))

  const capture: AppShape["capture"] = Effect.fn("App.capture")(function* (
    tool: ToolRun
  ): Effect.fn.Return<ToolAnswer, ToolUnstarted> {
    return yield* Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* spawned({ tool, streams: { stdin: "ignore" } })
        const text = (stream: Stream.Stream<Uint8Array, PlatformError.PlatformError>) =>
          stream.pipe(Stream.decodeText, Stream.mkString)
        return yield* Effect.all(
          { stdout: text(handle.stdout), stderr: text(handle.stderr), code: handle.exitCode },
          { concurrency: "unbounded" }
        )
      })
    ).pipe(Effect.mapError(unstarted(tool)))
  })

  const attach: AppShape["attach"] = Effect.fn("App.attach")(function* (
    tool: ToolRun
  ): Effect.fn.Return<number, ToolUnstarted> {
    return yield* spawned({ tool, streams: { stdin: "inherit", stdout: "inherit", stderr: "inherit" } }).pipe(
      Effect.flatMap((handle) => handle.exitCode.pipe(Effect.mapError(unstarted(tool)))),
      Effect.scoped
    )
  })

  const started: AppShape["started"] = Effect.fn("App.started")(function* (input: {
    readonly tool: ToolRun
    readonly log: string
  }): Effect.fn.Return<void, ToolUnstarted, Scope.Scope> {
    const handle = yield* spawned({ tool: input.tool, streams: { stdin: "ignore" } })
    yield* handle.all.pipe(
      Stream.run(fs.sink(input.log)),
      Effect.ignore({ log: "Warn", message: "the tool's output could not be written to its log" }),
      Effect.forkScoped
    )
  })

  const running: AppShape["running"] = Effect.fn("App.running")(function* (
    tool: ToolRun
  ): Effect.fn.Return<Running, ToolUnstarted, Scope.Scope> {
    // A group of its own, so the group is what is stopped: a dev server's own children (workerd) stop with it. It is
    // given five seconds before it is killed.
    const handle = yield* spawned({ tool, streams: { stdin: "ignore", detached: true, forceKillAfter: "5 seconds" } })
    const said = handle.all.pipe(Stream.decodeText, Stream.ignore({ log: "Warn" }))
    const exited = handle.exitCode.pipe(Effect.orElseSucceed(() => -1))
    return { said, exited }
  })

  const exists: AppShape["exists"] = (path) => fs.exists(path).pipe(Effect.orElseSucceed(() => false))

  const writeErr: AppShape["writeErr"] = (text) =>
    Stream.make(text).pipe(
      Stream.run(stdio.stderr()),
      Effect.mapError((cause) =>
        CommandFailed.make({ message: `Standard error could not be written: ${cause.message}` })
      )
    )

  return App.of({ dir, file, installed, capture, attach, started, running, exists, writeErr })
})

/**
 * The app's folder and its tools.
 *
 * @category services
 */
export class App extends Context.Service<App, AppShape>()($I.id("App")) {
  /** Uses this module's location to select the inventory app. */
  static readonly layer = here.pipe(Effect.flatMap(make), Layer.effect(App))

  /** The app as if it were the folder `dir`: a test's planted tree. */
  static readonly inFolder = (dir: string) => Layer.effect(App, make(dir))
}
