/**
 * `map state` and `map routes`: the two commands the `explorer` skill writes and reads a walk's state graph with.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examplesAt } from "@beep/cli-help/Mount"

import { RoutesReport } from "./Routes.schema.ts"
import { StateGraphError, StateId, StateReceipt } from "./StateGraph.schema.ts"
import { graphFile, readRoutes, recordSnapshot } from "./StateGraph.task.ts"
import { StateGraphStore } from "./StateGraphStore.service.ts"
import type { Target } from "./Target.schema.ts"
import { readTarget } from "./TargetFile.task.ts"

const { example } = examplesAt("bun run beep map")

const targetFlag = Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file"))
const graphFlag = Flag.String("graph").pipe(
  Flag.withDescription("The state graph file; by default states.json in the target's map folder"),
  Flag.optional
)

const target = (file: string) =>
  readTarget(file).pipe(Effect.mapError(() => StateGraphError.make({ message: `Could not read the target ${file}` })))

const paired = <A, B>(input: { readonly left: O.Option<A>; readonly right: O.Option<B>; readonly what: string }) =>
  O.isSome(input.left) === O.isSome(input.right)
    ? Effect.succeed(input.left.pipe(O.zipWith(input.right, (a, b) => [a, b] as const)))
    : Effect.fail(StateGraphError.make({ message: `${input.what} go together` }))

// What both commands need: the state graph's store, the file system and paths.
type CommandNeeds = StateGraphStore | FileSystem.FileSystem | Path.Path

// Both commands read the target, then find the state graph's file from it.
const targetAndGraph = Effect.fn("Map.targetAndGraph")(function* (input: {
  readonly target: string
  readonly graph: O.Option<string>
}): Effect.fn.Return<
  { readonly read: { readonly target: Target; readonly targetDirectory: string }; readonly graph: string },
  StateGraphError,
  FileSystem.FileSystem | Path.Path
> {
  const read = yield* target(input.target)
  const graph = yield* graphFile(Struct.assign(read, { graph: input.graph }))
  return { read, graph }
})

/**
 * Record the screen a driver's snapshot shows as a state of the walk's graph.
 *
 * @category programs
 */
export const stateCommand = Command.make(
  "state",
  {
    target: targetFlag,
    graph: graphFlag,
    snapshot: Flag.String("snapshot").pipe(
      Flag.withDescription("The driver's accessibility snapshot of the screen, saved outside every repository")
    ),
    url: Flag.String("url").pipe(Flag.withDescription("The page's address when the snapshot was taken")),
    from: Flag.String("from").pipe(
      Flag.withDescription("The id of the state the action was taken in; with --action"),
      Flag.optional
    ),
    action: Flag.String("action").pipe(
      Flag.withDescription('What the agent did, as the control\'s role and name: click button "Add a person"'),
      Flag.optional
    ),
    driver: Flag.String("driver").pipe(
      Flag.withDescription("The driver and its version, for a new graph: playwright-cli 0.1.25"),
      Flag.optional
    ),
    harness: Flag.String("harness").pipe(
      Flag.withDescription("The agent harness and its version, for a new graph: claude-code 2.1.337"),
      Flag.optional
    )
  },
  Effect.fn("Map.stateCommand")(function* (input): Effect.fn.Return<
    void,
    StateGraphError | S.SchemaError,
    CommandNeeds
  > {
    const { read, graph } = yield* targetAndGraph(input)
    const fromAndAction = yield* paired({ left: input.from, right: input.action, what: "--from and --action" })
    const step = yield* O.match(fromAndAction, {
      onNone: () => Effect.succeedNone,
      onSome: ([from, action]) =>
        S.decodeEffect(StateId)(from).pipe(
          Effect.mapBoth({
            onSuccess: (id) => O.some({ from: id, action }),
            onFailure: () => StateGraphError.make({ message: "--from is not a state id" })
          })
        )
    })
    const walk = yield* paired({ left: input.driver, right: input.harness, what: "--driver and --harness" })
    const receipt = yield* recordSnapshot({
      target: read.target,
      graph,
      snapshot: input.snapshot,
      url: input.url,
      step,
      walk: O.map(walk, ([driver, harness]) => ({ driver, harness }))
    })
    const encoded = yield* S.encodeEffect(S.fromJsonString(StateReceipt))(receipt)
    yield* Console.log(encoded)
  })
).pipe(
  Command.withDescription(
    "Record the screen a driver's accessibility snapshot shows as a state of the walk's graph (route template, open dialog or menu, selected tabs, hash of the normalised snapshot), with the action that led to it. Prints the state and whether it is new. Sends no request."
  ),
  example({
    words:
      "--target <file> --snapshot <run>/s2.yml --url http://localhost:5173/people --from <id> --action 'click link \"People\"'",
    does: "Adds the state a click led to, and the step"
  }),
  Command.provide(StateGraphStore.layer)
)

/**
 * List the routes the walk reached, those it saw and did not reach, and those the target denies.
 *
 * @category programs
 */
export const routesCommand = Command.make(
  "routes",
  {
    target: targetFlag,
    graph: graphFlag,
    bundles: Flag.String("bundles").pipe(
      Flag.withDescription("A folder of saved script bundles; every .js, .mjs and .cjs file under it is read"),
      Flag.optional
    )
  },
  Effect.fn("Map.routesCommand")(function* (input): Effect.fn.Return<
    void,
    StateGraphError | S.SchemaError,
    CommandNeeds
  > {
    const { read, graph } = yield* targetAndGraph(input)
    const report = yield* readRoutes({ target: read.target, graph, bundles: input.bundles })
    const encoded = yield* S.encodeEffect(S.fromJsonString(RoutesReport))(report)
    yield* Console.log(encoded)
  })
).pipe(
  Command.withDescription(
    "List every route the app is known to have: the routes the walk's states are on (Reached), the routes a state links to or a saved bundle names that no state is on (Unreached), and those the target denies or never records (Denied), each with where it was seen. Sends no request."
  ),
  example({
    words: "--target <file> --bundles <folder of saved scripts>",
    does: "Prints the routes of the walk's graph with the ones it has not reached"
  }),
  Command.provide(StateGraphStore.layer)
)
