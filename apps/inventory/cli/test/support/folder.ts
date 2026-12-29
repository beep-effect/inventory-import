/**
 * A command line of the app's CLI run on a small app folder written to a real temporary folder: the files a test
 * names, the App service pointed at that folder with the tools a test stands in for, the environment the test gives
 * (and nothing of the process's own), and a console that keeps what was printed. Every case builds its own folder,
 * and it is removed when the case's scope closes.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import type * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import * as TestConsole from "effect/testing/TestConsole"

import type { AppShape, ToolRun } from "../../src/App.service.ts"
import { App } from "../../src/App.service.ts"
import { ToolUnstarted } from "../../src/Cli.errors.ts"
import { Journey } from "../../src/commands/Journey/Journey.service.ts"

/** File contents by path from the app's folder. */
export type Tree = R.ReadonlyRecord<string, string>

/** What a command run in a folder gave: what it printed on each stream, and how it ended. */
export interface Ran<A, E> {
  readonly out: ReadonlyArray<string>
  readonly err: ReadonlyArray<string>
  readonly result: Result.Result<A, E>
}

/** What a command line run in a folder gave, and where the folder was (it is removed once the run ends). */
export interface RanIn<E> extends Ran<void, E> {
  readonly root: string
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

/** What the commands of `journey` and `feed` need beside the App: the journeys' own service and randomness. */
export const journeyServices = Layer.merge(SecureRandom.layerWebCrypto, Journey.layer)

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
 * The app's command line for one group, as `bin.main.ts` runs it (`inventory <group> <command>`), its version aside.
 * A test gives it the group's command, then runs the result with the words typed after `inventory`.
 */
export const cliOf = <const Name extends string, Input, ContextInput, E, Requires>(
  group: Command.Command<Name, Input, ContextInput, E, Requires>
) => Command.runWith(Command.make("inventory").pipe(Command.withSubcommands([group])), { version: "0.0.0" })

/**
 * Runs one command of a hosted check, typed as `words` after `inventory`, on an empty folder: `env` is the whole
 * environment and `fetch` answers every request it sends, to the deployed site and to a provider alike.
 */
export const ranAgainst = <
  const Name extends string,
  Input,
  ContextInput,
  E,
  Requires extends App | NodeServices.NodeServices
>(input: {
  readonly command: Command.Command<Name, Input, ContextInput, E, Requires>
  readonly words: ReadonlyArray<string>
  readonly env: R.ReadonlyRecord<string, string>
  readonly fetch: typeof globalThis.fetch
}) =>
  ranIn({
    tree: {},
    env: input.env,
    run: cliOf(input.command)(input.words).pipe(Effect.provideService(FetchHttpClient.Fetch, input.fetch))
  })

/** The app on `root`, with the tools a test stands in for in place of its own. */
const appWith = (input: { readonly root: string; readonly tools: Partial<AppShape> }) =>
  App.pipe(
    Effect.map((app) => App.of({ ...app, ...input.tools })),
    Layer.effect(App),
    Layer.provide(App.inFolder(input.root))
  )

/**
 * Runs a command line (`run`) with the App service on a temporary folder that holds `tree`, the tools `tools` gives
 * stood in for, and `env` as the whole environment; gives back what it printed, how it ended and where the folder was.
 */
export const ranIn = Effect.fnUntraced(function* <E>(input: {
  readonly tree: Tree
  readonly run: Effect.Effect<void, E, App | NodeServices.NodeServices | HttpClient.HttpClient>
  readonly tools?: (root: string) => Effect.Effect<Partial<AppShape>, never, FileSystem.FileSystem | Path.Path>
  readonly env?: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<RanIn<E>, never, Scope.Scope> {
  // Fresh, so each run has a console of its own, also when a case runs several.
  const context = yield* Layer.mergeAll(NodeServices.layer, TestConsole.layer, FetchHttpClient.layer).pipe(
    Layer.fresh,
    Layer.build
  )
  return yield* Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-cli-" }).pipe(Effect.orDie)
    yield* planted({ root, tree: input.tree })
    const tools = yield* O.match(O.fromUndefinedOr(input.tools), {
      onNone: () => Effect.succeed({}),
      onSome: (made) => made(root)
    })
    const app = yield* Layer.build(appWith({ root, tools }).pipe(Layer.fresh))
    const env = O.getOrElse(O.fromUndefinedOr(input.env), () => ({}))
    const result = yield* input.run.pipe(
      Effect.provideContext(app),
      Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(env)),
      Effect.result
    )
    const { out, err } = yield* printed
    return { out, err, result, root }
  }).pipe(Effect.provideContext(context))
}, Effect.scoped)

/** The App's tools for a case that starts none: attaching, capturing or running any tool fails, naming it. */
export const noTools = (_root: string): Effect.Effect<Partial<AppShape>> => {
  const asked = (tool: ToolRun) =>
    Effect.fail(ToolUnstarted.make({ tool: tool.command, reason: "a case here starts no tool" }))
  const attach: AppShape["attach"] = asked
  const capture: AppShape["capture"] = asked
  const running: AppShape["running"] = asked
  return Effect.succeed({ attach, capture, running })
}
