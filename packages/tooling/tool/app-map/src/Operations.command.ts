/**
 * `map operations`: the GraphQL operations of a saved capture, typed against the kept schema.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examplesAt } from "@beep/cli-help/Mount"

import type { IntrospectError } from "./Introspect.task.ts"
import { keptIntrospection } from "./Introspect.task.ts"
import { clientSchema } from "./Introspection.rules.ts"
import { IntrospectionRecord } from "./Introspection.schema.ts"
import { operationsReport } from "./Operations.rules.ts"
import { OperationsReport } from "./Operations.schema.ts"
import { Target } from "./Target.schema.ts"

const { example } = examplesAt("bun run beep map")

/**
 * Group a saved capture's GraphQL operations, add documents from saved bundles, and type them against the kept schema.
 *
 * @category programs
 */
export const operationsCommand = Command.make(
  "operations",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    har: Flag.String("har").pipe(Flag.withDescription("Path to a saved capture (HAR) of the target")),
    bundles: Flag.String("bundle").pipe(
      Flag.withDescription("Path to a saved script bundle to read GraphQL documents from; repeat for more"),
      Flag.atLeast(0)
    )
  },
  Effect.fn("Map.operationsCommand")(function* ({
    target,
    har,
    bundles
  }): Effect.fn.Return<
    void,
    string | S.SchemaError | PlatformError.PlatformError | IntrospectError,
    FileSystem.FileSystem | Path.Path
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const file = yield* fs.readFileString(target)
    const policy = yield* S.decodeEffect(S.fromJsonString(Target))(file).pipe(
      Effect.mapError(() => "Invalid target file")
    )
    const kept = yield* keptIntrospection({ target: policy, targetDirectory: paths.dirname(paths.resolve(target)) })
    const record = O.getOrUndefined(kept)?.record
    if (record === undefined || !IntrospectionRecord.guards.Kept(record))
      return yield* Effect.fail("No schema is kept for this target; run map introspect first")
    const schema = yield* Effect.fromResult(clientSchema(record.schema))
    const capture = yield* fs.readFileString(har)
    const parsed = yield* S.decodeEffect(S.fromJsonString(S.Json))(capture).pipe(
      Effect.mapError(() => "The capture is not JSON")
    )
    const sources = yield* Effect.forEach(bundles, (bundle) => fs.readFileString(bundle), { concurrency: 1 })
    const report = operationsReport({
      target: policy,
      schemaDate: record.date,
      schema,
      har: parsed,
      bundles: sources
    })
    const encoded = yield* S.encodeEffect(S.fromJsonString(OperationsReport))(report)
    yield* Console.log(encoded)
  })
).pipe(
  Command.withDescription(
    "Read a saved capture and bundles, group GraphQL operations by root fields and document hash, type them against the kept schema, and list rejected operations and unused root fields. Sends no request."
  ),
  example({
    words: "--target <file> --har <capture.har> --bundle <app.js>",
    does: "Prints the target's captured GraphQL operations typed against its kept schema"
  })
)
