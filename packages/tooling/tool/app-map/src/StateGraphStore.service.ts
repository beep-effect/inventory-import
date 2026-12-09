/**
 * Where a walk's state graph is kept: one JSON file in the target's map folder, read whole and replaced whole.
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

import { withStatics } from "@beep/schema/SchemaUtils"

import { StateGraph, StateGraphError } from "./StateGraph.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Read and replace one state graph file.
 *
 * @category services
 */
export interface StateGraphStoreShape {
  /** The graph in the file, or none when the file does not exist yet. A file that does not decode fails. */
  readonly read: (file: string) => Effect.Effect<O.Option<StateGraph>, StateGraphError>
  /** Replace the file with the graph: written beside it first, then renamed over it, so a reader never sees half. */
  readonly write: (input: { readonly file: string; readonly graph: StateGraph }) => Effect.Effect<void, StateGraphError>
}

const codec = S.fromJsonString(StateGraph).pipe(
  withStatics((json) => ({ decodeEffect: S.decodeEffect(json), encodeEffect: S.encodeEffect(json) }))
)

/**
 * The state graph file of a walk
 *
 * **Details**
 *
 * The live layer reads and writes through the file system. The file is owner-only (mode 600).
 *
 * @category services
 */
export class StateGraphStore extends Context.Service<StateGraphStore, StateGraphStoreShape>()(
  $I.id("StateGraphStore")
) {
  /** Keep the graph in a file on disk. */
  static readonly layer: Layer.Layer<StateGraphStore, never, FileSystem.FileSystem | Path.Path> = Layer.effect(
    StateGraphStore,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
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
      const write: StateGraphStoreShape["write"] = Effect.fn("StateGraphStore.write")(function* ({
        file,
        graph
      }): Effect.fn.Return<void, StateGraphError> {
        const failed = () => StateGraphError.make({ message: `Could not write the state graph ${file}` })
        const text = yield* codec.encodeEffect(graph).pipe(Effect.mapError(failed))
        const beside = paths.join(paths.dirname(file), `.${paths.basename(file)}.writing`)
        yield* fs.writeFileString(beside, `${text}\n`, { mode: 0o600 }).pipe(Effect.mapError(failed))
        yield* fs.rename(beside, file).pipe(Effect.mapError(failed))
      })
      return StateGraphStore.of({ read, write })
    })
  )
}
