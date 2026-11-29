/**
 * The app as its commands see it: its folder (`apps/inventory`), a file of an installed package, and the tools a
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
import type * as Scope from "effect/Scope"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CommandFailed, ToolUnstarted } from "./Cli.errors.ts"

/** A tool to run: the program, its arguments, and the variables it gets beside the process's own. */
export interface ToolRun {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly env: Readonly<Record<string, string>>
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
  /** The app's folder, absolute: `apps/inventory`. */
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
  /** Writes text to standard error as it is, with no line break added. */
  readonly writeErr: (text: string) => Effect.Effect<void>
}

/** The app's folder, from this file's address: two folders up from `cli/src`. */
const here = Effect.gen(function* () {
  const path = yield* Path.Path
  const dir = yield* path.fromFileUrl(new URL("../../", import.meta.url)).pipe(Effect.orDie)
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
    env: { ...tool.env },
    extendEnv: true,
    // In the terminal's process group, as `spawnSync` and `spawn` start a child: Ctrl-C reaches it directly.
    detached: false
  })

  const capture: AppShape["capture"] = Effect.fn("App.capture")(function* (
    tool: ToolRun
  ): Effect.fn.Return<ToolAnswer, ToolUnstarted> {
    return yield* Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* spawner.spawn(
          ChildProcess.make(tool.command, tool.args, { ...options(tool), stdin: "ignore" })
        )
        const [stdout, stderr, code] = yield* Effect.all(
          [
            handle.stdout.pipe(Stream.decodeText, Stream.mkString),
            handle.stderr.pipe(Stream.decodeText, Stream.mkString),
            handle.exitCode
          ],
          { concurrency: "unbounded" }
        )
        return { stdout, stderr, code }
      })
    ).pipe(Effect.mapError(unstarted(tool)))
  })

  const attach: AppShape["attach"] = Effect.fn("App.attach")(function* (
    tool: ToolRun
  ): Effect.fn.Return<number, ToolUnstarted> {
    return yield* Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* spawner.spawn(
          ChildProcess.make(tool.command, tool.args, {
            ...options(tool),
            stdin: "inherit",
            stdout: "inherit",
            stderr: "inherit"
          })
        )
        return yield* handle.exitCode
      })
    ).pipe(Effect.mapError(unstarted(tool)))
  })

  const started: AppShape["started"] = Effect.fn("App.started")(function* (input: {
    readonly tool: ToolRun
    readonly log: string
  }): Effect.fn.Return<void, ToolUnstarted, Scope.Scope> {
    const handle = yield* spawner
      .spawn(ChildProcess.make(input.tool.command, input.tool.args, { ...options(input.tool), stdin: "ignore" }))
      .pipe(Effect.mapError(unstarted(input.tool)))
    yield* handle.all.pipe(
      Stream.run(fs.sink(input.log)),
      Effect.ignore({ log: "Warn", message: "What the started tool printed could not be written to its log file" }),
      Effect.forkScoped
    )
  })

  const writeErr: AppShape["writeErr"] = (text) => Stream.make(text).pipe(Stream.run(stdio.stderr()), Effect.orDie)

  return App.of({ dir, file, installed, capture, attach, started, writeErr })
})

/**
 * The app's folder and its tools.
 *
 * @category services
 */
export class App extends Context.Service<App, AppShape>()("@inventory/app/cli/src/App.service/App") {
  /** The app around this file: two folders up from `cli/src`. */
  static readonly layer = Layer.effect(App, Effect.flatMap(here, make))

  /** The app as if it were the folder `dir`: a test's planted tree. */
  static readonly inFolder = (dir: string) => Layer.effect(App, make(dir))
}
