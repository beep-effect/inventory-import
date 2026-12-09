/**
 * The programs of `map state` and `map routes`: record one snapshot as a state of the walk's graph, and list the
 * routes the walk reached and did not.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"

import { readBundleFiles } from "./BundleFiles.task.ts"
import { externalDirectory, outsideGit } from "./RawFolder.task.ts"
import { isDenied, knownRoutes } from "./Routes.rules.ts"
import { RoutesReport } from "./Routes.schema.ts"
import { recordState, stateOf } from "./StateGraph.rules.ts"
import type { StateId, StateReceipt as StateReceiptType } from "./StateGraph.schema.ts"
import { SnapshotFile, StateGraph, StateGraphError, StateReceipt } from "./StateGraph.schema.ts"
import { StateGraphStore } from "./StateGraphStore.service.ts"
import type { Target } from "./Target.schema.ts"

/**
 * The graph file: the one given, or `states.json` in the target's map folder; either way outside every repository
 *
 * @category programs
 */
export const graphFile = Effect.fn("Map.graphFile")(function* (input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly graph: O.Option<string>
}): Effect.fn.Return<string, StateGraphError, FileSystem.FileSystem | Path.Path> {
  const paths = yield* Path.Path
  const refused = (reason: string) => () => StateGraphError.make({ message: reason })
  return yield* O.match(input.graph, {
    onNone: () =>
      externalDirectory({ raw: input.target.folders.map, targetDirectory: input.targetDirectory }).pipe(
        Effect.mapBoth({
          onSuccess: (folder) => paths.join(folder, "states.json"),
          onFailure: refused("The target's map folder must be outside every Git repository")
        })
      ),
    onSome: (file) => {
      const resolved = paths.resolve(file)
      return externalDirectory({ raw: paths.dirname(resolved), targetDirectory: input.targetDirectory }).pipe(
        Effect.mapBoth({
          onSuccess: (folder) => paths.join(folder, paths.basename(resolved)),
          onFailure: refused("The state graph must be outside every Git repository")
        })
      )
    }
  })
})

/**
 * Read one saved snapshot as a state and add it, with the step that led to it, to the walk's graph
 *
 * **Details**
 *
 * Refuses a page whose host the target does not list, a page whose path or route the target denies or never records,
 * a snapshot file inside a repository, and a step from a state the graph does not hold. The graph is created by the
 * first call, which must name the driver and the harness.
 *
 * @category programs
 */
export const recordSnapshot = Effect.fn("Map.recordSnapshot")(function* (input: {
  readonly target: Target
  readonly graph: string
  readonly snapshot: string
  readonly url: string
  readonly step: O.Option<{ readonly from: StateId; readonly action: string }>
  readonly walk: O.Option<{ readonly driver: string; readonly harness: string }>
}): Effect.fn.Return<StateReceiptType, StateGraphError, StateGraphStore | FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const store = yield* StateGraphStore
  const page = yield* Effect.try({
    try: () => new URL(input.url),
    catch: () => StateGraphError.make({ message: "The page address is not a URL" })
  })
  if (!A.contains(input.target.hosts, page.host))
    return yield* StateGraphError.make({ message: `The page's host ${page.host} is not one of the target's hosts` })
  // The page's own path first: a denied /people/123 is recorded as /people/:id, which the deny list may not name.
  if (isDenied({ route: page.pathname, target: input.target }))
    return yield* StateGraphError.make({ message: `The target denies or never records ${page.pathname}` })
  const file = paths.resolve(input.snapshot)
  const real = yield* fs
    .realPath(file)
    .pipe(Effect.mapError(() => StateGraphError.make({ message: `Could not read the snapshot ${input.snapshot}` })))
  yield* outsideGit(paths.dirname(real)).pipe(
    Effect.mapError(() => StateGraphError.make({ message: "The snapshot must be saved outside every Git repository" }))
  )
  const bytes = yield* fs
    .readFile(real)
    .pipe(Effect.mapError(() => StateGraphError.make({ message: `Could not read the snapshot ${input.snapshot}` })))
  const decoded = new TextDecoder().decode(bytes)
  const snapshotFile = SnapshotFile.make({ path: real, sha256: bytesToHex(sha256(bytes)) })
  const seenAt = yield* DateTime.now
  return yield* store.update({
    file: input.graph,
    change: Effect.fnUntraced(function* (
      held: O.Option<StateGraph>
    ): Effect.fn.Return<{ readonly graph: StateGraph; readonly result: StateReceiptType }, StateGraphError> {
      const graph = yield* O.match(held, {
        onSome: Effect.succeed,
        onNone: () =>
          O.match(input.walk, {
            onNone: () =>
              Effect.fail(
                StateGraphError.make({ message: "A new state graph needs --driver and --harness on its first state" })
              ),
            onSome: (walk) =>
              Effect.succeed(StateGraph.make({ target: input.target.id, ...walk, states: [], transitions: [] }))
          })
      })
      if (graph.target !== input.target.id)
        return yield* StateGraphError.make({
          message: `The state graph is target ${graph.target}'s, not ${input.target.id}'s`
        })
      const step = input.step
      if (O.isSome(step) && !A.some(graph.states, (state) => state.id === step.value.from))
        return yield* StateGraphError.make({ message: `The graph holds no state ${step.value.from} to step from` })
      const state = stateOf({
        path: page.pathname,
        snapshot: decoded,
        file: snapshotFile,
        hosts: input.target.hosts,
        templates: A.dedupe(A.map(graph.states, (entry) => entry.route)),
        seenAt
      })
      if (isDenied({ route: state.route, target: input.target }))
        return yield* StateGraphError.make({ message: `The target denies or never records ${state.route}` })
      const next = recordState({ graph, state, step })
      return {
        graph: next.graph,
        result: StateReceipt.make({
          state: next.state,
          added: next.added,
          states: next.graph.states.length,
          graph: input.graph
        })
      }
    })
  })
})

/**
 * Every route the walk and the saved bundles know, with whether the walk reached it
 *
 * **Details**
 *
 * Refuses a graph another target's walk wrote.
 *
 * @category programs
 */
export const readRoutes = Effect.fn("Map.readRoutes")(function* (input: {
  readonly target: Target
  readonly graph: string
  readonly bundles: O.Option<string>
}): Effect.fn.Return<RoutesReport, StateGraphError, StateGraphStore | FileSystem.FileSystem | Path.Path> {
  const store = yield* StateGraphStore
  const graph = yield* store.read(input.graph).pipe(
    Effect.flatMap(
      O.match({
        onNone: () => Effect.fail(StateGraphError.make({ message: `No state graph at ${input.graph}` })),
        onSome: Effect.succeed
      })
    )
  )
  if (graph.target !== input.target.id)
    return yield* StateGraphError.make({
      message: `The state graph is target ${graph.target}'s, not ${input.target.id}'s`
    })
  const unreadable = (what: string) => () => StateGraphError.make({ message: `Could not read ${what}` })
  const bundles = yield* readBundleFiles({ folder: input.bundles, unreadable })
  return RoutesReport.make({
    target: input.target.id,
    graph: input.graph,
    routes: knownRoutes({ graph, bundles, target: input.target })
  })
})
