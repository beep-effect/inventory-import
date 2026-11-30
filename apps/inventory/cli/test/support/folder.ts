/**
 * A command run on a small app folder written to a real temporary folder: the files a test names, the App service
 * pointed at that folder, and a console that keeps what was printed. Every case builds its own folder, and it is
 * removed when the case ends.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import type * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import type * as Stdio from "effect/Stdio"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestConsole from "effect/testing/TestConsole"

import { App } from "../../src/App.service.ts"

/** File contents by path from the app's folder. */
export type Tree = Readonly<Record<string, string>>

/** What a command run in a folder gave: what it printed on each stream, and how it ended. */
export interface Ran<A, E> {
  readonly out: ReadonlyArray<string>
  readonly err: ReadonlyArray<string>
  readonly result: Result.Result<A, E>
}

/** Gives `effect` what `layer` makes, built for this run and let go when it ends. */
export const built =
  <ROut, E2, R2>(layer: Layer.Layer<ROut, E2, R2>) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    layer.pipe(
      Layer.build,
      Effect.flatMap((context) => Effect.provideContext(effect, context)),
      Effect.scoped
    )

/** Every file of `tree` written under `root`, with the folders it needs. */
export const planted = Effect.fnUntraced(function* (input: {
  readonly root: string
  readonly tree: Tree
}): Effect.fn.Return<void, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  yield* Effect.forEach(
    R.toEntries(input.tree),
    ([name, text]) =>
      fs
        .makeDirectory(path.dirname(path.join(input.root, name)), { recursive: true })
        .pipe(Effect.andThen(fs.writeFileString(path.join(input.root, name), text)), Effect.orDie),
    { concurrency: 1, discard: true }
  )
})

/** What the console kept, as text: each line logged, and each line written to standard error. */
export const printed = Effect.gen(function* () {
  const logs = yield* TestConsole.logLines
  const errors = yield* TestConsole.errorLines
  return { out: A.map(logs, String), err: A.map(errors, String) }
})

/**
 * Runs `command` with the App service on a temporary folder that holds `tree`, and gives back what it printed and how
 * it ended.
 */
export const inFolder = Effect.fnUntraced(
  function* <A, E>(input: {
    readonly tree: Tree
    readonly command: Effect.Effect<A, E, App | FileSystem.FileSystem>
  }): Effect.fn.Return<
    Ran<A, E>,
    never,
    ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Scope.Scope | Stdio.Stdio
  > {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-cli-" }).pipe(Effect.orDie)
    yield* planted({ root, tree: input.tree })
    const result = yield* Effect.result(input.command.pipe(built(App.inFolder(root))))
    const { out, err } = yield* printed
    return { out, err, result }
  },
  built(Layer.merge(NodeServices.layer, TestConsole.layer))
)
