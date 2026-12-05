/**
 * `map stack`: name a target app's stack, with the evidence for each finding, from a saved capture.
 *
 * @packageDocumentation
 */

import * as Os from "node:os"

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { examplesAt } from "@beep/cli-help/Mount"

import { StackError, StackReport } from "./Stack.schema.ts"
import { readStack } from "./Stack.task.ts"
import { StackDns } from "./StackDns.service.ts"
import { StackSources } from "./StackSources.service.ts"
import { Target } from "./Target.schema.ts"

const { example } = examplesAt("bun run beep map")
const defaultCache = "~/.cache/app-map/stack"

/** Read a target app's stack from a saved capture and print it with its evidence.
 * @category programs
 */
export const stackCommand = Command.make(
  "stack",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    capture: Flag.String("capture").pipe(Flag.withDescription("The saved capture, an HTTP archive")),
    bundles: Flag.String("bundles").pipe(
      Flag.withDescription("A folder of saved script bundles; every .js, .mjs and .cjs file under it is read"),
      Flag.optional
    ),
    cache: Flag.String("cache").pipe(
      Flag.withDescription("Where the pinned rules are kept once fetched, outside every repository"),
      Flag.withDefault(defaultCache)
    )
  },
  Effect.fn("Map.stackCommand")(function* ({
    target,
    capture,
    bundles,
    cache
  }): Effect.fn.Return<
    void,
    StackError | S.SchemaError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const policy = yield* fs.readFileString(target).pipe(
      Effect.flatMap(S.decodeEffect(S.fromJsonString(Target))),
      Effect.mapError(() => StackError.make({ message: "Invalid target file" }))
    )
    const folder = Str.startsWith("~/")(cache) ? paths.join(Os.homedir(), Str.slice(2)(cache)) : paths.resolve(cache)
    const services = Layer.mergeAll(
      StackSources.layer(folder).pipe(Layer.provide(FetchHttpClient.layer)),
      StackDns.layer
    )
    // The command is the entry point of the stack readers: their layers are given here, once.
    // @effect-diagnostics-next-line strictEffectProvide:off
    const report = yield* readStack({ target: policy, capture, bundles }).pipe(Effect.provide(services))
    const encoded = yield* S.encodeEffect(S.fromJsonString(StackReport))(report)
    yield* Console.log(encoded)
  })
).pipe(
  Command.withDescription(
    "Name a target app's stack from a saved capture and bundles, each finding with its evidence. Sends no request to the target: the only requests are the pinned rules, fetched once into the cache, and one DNS query per apex host."
  ),
  example({
    words: "--target packages/tooling/tool/app-map/targets/inventory.json --capture <capture.har> --bundles <folder>",
    does: "Prints the own app's stack as JSON with the evidence for each finding"
  })
)
