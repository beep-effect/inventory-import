/**
 * Where a walk's state graph is kept: one JSON file in the target's map folder, read whole and replaced whole, one
 * writer at a time.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import { StateGraph, StateGraphError } from "./StateGraph.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Read one state graph file, and change it one writer at a time.
 *
 * @category services
 */
export interface StateGraphStoreShape {
  /** The graph in the file, or none when the file does not exist yet. A file that does not decode fails. */
  readonly read: (file: string) => Effect.Effect<O.Option<StateGraph>, StateGraphError>
  /**
   * Read the graph, change it and replace the file, holding the graph's lock from the read to the replacement, so two
   * writers never both change the graph they read and one of them lose the other's states. The new graph is written
   * to a file of its own beside the graph first, then renamed over it, so a reader never sees half.
   */
  readonly update: <A>(input: {
    readonly file: string
    readonly change: (
      held: O.Option<StateGraph>
    ) => Effect.Effect<{ readonly graph: StateGraph; readonly result: A }, StateGraphError>
  }) => Effect.Effect<A, StateGraphError>
}

const codec = S.fromJsonString(StateGraph).pipe(
  withStatics((json) => ({ decodeEffect: S.decodeEffect(json), encodeEffect: S.encodeEffect(json) }))
)

/**
 * The state graph file of a walk
 *
 * **Details**
 *
 * The live layer reads and writes through the file system. The file is owner-only (mode 600). The lock is the
 * kernel's lock on `.<graph>.lock` beside the graph, held by a `flock` process that ends with the command, so a
 * command cut off leaves no lock behind; a second writer waits up to 30 seconds for it.
 *
 * @category services
 */
export class StateGraphStore extends Context.Service<StateGraphStore, StateGraphStoreShape>()(
  $I.id("StateGraphStore")
) {
  /** Keep the graph in a file on disk. */
  static readonly layer: Layer.Layer<
    StateGraphStore,
    never,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > = Layer.effect(
    StateGraphStore,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const read: StateGraphStoreShape["read"] = Effect.fn("StateGraphStore.read")(function* (
        file: string
      ): Effect.fn.Return<O.Option<StateGraph>, StateGraphError> {
        const exists = yield* fs
          .exists(file)
          .pipe(Effect.mapError(() => StateGraphError.make({ message: `Could not look for the state graph ${file}` })))
        if (!exists) return O.none()
        const text = yield* fs
          .readFileString(file)
          .pipe(Effect.mapError(() => StateGraphError.make({ message: `Could not read the state graph ${file}` })))
        const graph = yield* codec
          .decodeEffect(text)
          .pipe(Effect.mapError(() => StateGraphError.make({ message: `The state graph ${file} does not decode` })))
        return O.some(graph)
      })
      // Hold the graph's lock until the scope closes: a flock process keeps it and echoes the line it was given once
      // it holds it.
      const lock = Effect.fnUntraced(function* (file: string): Effect.fn.Return<void, StateGraphError, Scope.Scope> {
        const held = paths.join(paths.dirname(file), `.${paths.basename(file)}.lock`)
        const busy = () => StateGraphError.make({ message: `Another command held the state graph ${file} too long` })
        const unlockable = () => StateGraphError.make({ message: `Could not lock the state graph ${file}` })
        yield* fs.writeFileString(held, "", { flag: "a", mode: 0o600 }).pipe(Effect.mapError(unlockable))
        const holder = yield* spawner
          .spawn(
            ChildProcess.make("flock", ["--wait", "30", "--no-fork", held, "cat"], {
              stdin: Stream.concat(Stream.make("held\n"), Stream.never).pipe(Stream.encodeText),
              stdout: "pipe",
              stderr: "ignore"
            })
          )
          .pipe(Effect.mapError(unlockable))
        const answer = yield* holder.stdout.pipe(
          Stream.decodeText(),
          Stream.splitLines,
          Stream.runHead,
          Effect.mapError(unlockable),
          Effect.timeoutOrElse({ duration: "35 seconds", orElse: () => Effect.fail(busy()) })
        )
        if (!O.contains(answer, "held")) return yield* busy()
      })
      const replace = Effect.fnUntraced(function* ({
        file,
        graph
      }: {
        readonly file: string
        readonly graph: StateGraph
      }): Effect.fn.Return<void, StateGraphError> {
        const failed = () => StateGraphError.make({ message: `Could not write the state graph ${file}` })
        const text = yield* codec.encodeEffect(graph).pipe(Effect.mapError(failed))
        const unique = yield* Effect.sync(() => SecureRandom.uuidV4Unsafe())
        const beside = paths.join(paths.dirname(file), `.${paths.basename(file)}.${unique}.writing`)
        yield* fs.writeFileString(beside, `${text}\n`, { flag: "wx", mode: 0o600 }).pipe(Effect.mapError(failed))
        yield* fs.rename(beside, file).pipe(
          Effect.mapError(failed),
          Effect.onError(() =>
            fs
              .remove(beside)
              .pipe(
                Effect.ignore({
                  log: "Warn",
                  message: "A graph write that could not be renamed was left beside the graph"
                })
              )
          )
        )
      })
      const update: StateGraphStoreShape["update"] = ({ file, change }) =>
        Effect.scoped(
          lock(file).pipe(
            Effect.andThen(read(file)),
            Effect.flatMap(change),
            Effect.tap(({ graph }) => replace({ file, graph })),
            Effect.map(({ result }) => result)
          )
        ).pipe(Effect.withSpan("StateGraphStore.update"))
      return StateGraphStore.of({ read, update })
    })
  )
}
