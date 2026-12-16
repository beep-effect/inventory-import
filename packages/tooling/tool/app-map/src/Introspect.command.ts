/**
 * `map introspect`: the one GraphQL introspection request a target may receive.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { examplesAt } from "@beep/cli-help/Mount"
import { withStatics } from "@beep/schema/SchemaUtils"

import { IntrospectError, introspect, recordKind } from "./Introspect.task.ts"
import { IntrospectionRecord } from "./Introspection.schema.ts"
import { SecretReader } from "./SecretReader.service.ts"
import { readTarget } from "./TargetFile.task.ts"

const { example } = examplesAt("bun run beep map")
const SummaryFromJson = S.fromJsonString(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "Where the record is kept" })),
    outcome: S.String.pipe(S.annotateKey({ description: "The kind of record kept" })),
    date: S.String.pipe(S.annotateKey({ description: "When the record was written" }))
  })
).pipe(withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) })))

/**
 * Send one introspection request to the target and keep the answer or the refusal with its date.
 *
 * @category programs
 */
export const introspectCommand = Command.make(
  "introspect",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    endpoint: Flag.String("endpoint").pipe(
      Flag.withDescription("GraphQL endpoint; by default HTTPS to the API host at the first GraphQL path"),
      Flag.optional
    ),
    token: Flag.String("token").pipe(
      Flag.withDescription("An op:// reference from the target's secrets, sent as the bearer token"),
      Flag.optional
    )
  },
  Effect.fn("Map.introspectCommand")(function* ({
    target,
    endpoint,
    token
  }): Effect.fn.Return<
    void,
    string | S.SchemaError | PlatformError.PlatformError | IntrospectError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > {
    const read = yield* readTarget(target)
    const kept = yield* introspect({ ...read, endpoint, token }).pipe(
      Effect.provide([FetchHttpClient.layer, SecretReader.layerOp])
    )
    const said = yield* SummaryFromJson.encodeEffect({
      file: kept.file,
      outcome: recordKind(kept.record),
      date: kept.record.date
    })
    yield* Console.log(said)
    if (!IntrospectionRecord.guards.Kept(kept.record))
      return yield* IntrospectError.make({
        message: "The target did not answer with a schema; the outcome is kept and no further request will be sent"
      })
  })
).pipe(
  Command.withDescription(
    "Send at most one GraphQL introspection request to the target, keep its dated answer or refusal in the raw folder, and refuse every later run."
  ),
  example({
    words: "--target <file> --token op://<vault>/<item>/<field>",
    does: "Introspects the target's GraphQL endpoint once with a token read through 1Password"
  })
)
