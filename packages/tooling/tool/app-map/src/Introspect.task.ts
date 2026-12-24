/**
 * Send a target's one introspection request and keep its answer, or its refusal, with the date.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import * as G from "graphql"

import { withStatics } from "@beep/schema/SchemaUtils"

import { clientSchema, introspectionEndpoint } from "./Introspection.rules.ts"
import { IntrospectionFile, IntrospectionRecord } from "./Introspection.schema.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import { SecretReader } from "./SecretReader.service.ts"
import type { Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Introspection was not attempted, or its record could not be kept; the message holds no secret
 *
 * @see {@link IntrospectError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class IntrospectError extends S.TaggedError<IntrospectError, { readonly brand: unique symbol }>(
  $I.id("IntrospectError")
)(
  "IntrospectError",
  { message: S.NonEmptyString.pipe(S.annotateKey({ description: "Diagnostic without request or secret data" })) },
  { description: "Introspection was not attempted, or its record could not be kept; the message holds no secret" }
) {
  static readonly is = S.is(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

const failure = (message: string) => IntrospectError.make({ message })

/**
 * The kind of a kept record, in the words the command prints.
 *
 * @category formatting
 */
export const recordKind: (record: IntrospectionRecord) => string = IntrospectionRecord.match({
  Sent: () => "Sent",
  Kept: () => "Kept",
  Refused: () => "Refused",
  Unanswered: () => "Unanswered"
})
const QueryFromJson = S.fromJsonString(S.Struct({ query: S.String })).pipe(
  withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
)
const AnswerFromJson = S.fromJsonString(
  S.Struct({
    data: S.JsonObject.pipe(S.NullOr, S.optionalKey),
    errors: S.Struct({ message: S.String }).pipe(S.Array, S.optionalKey)
  })
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))

/** The file that keeps the target's introspection record. */
const recordFile = Effect.fn("Map.introspectionFile")(function* (input: {
  readonly target: Target
  readonly targetDirectory: string
}): Effect.fn.Return<string, IntrospectError, FileSystem.FileSystem | Path.Path> {
  const paths = yield* Path.Path
  const raw = yield* externalDirectory({ raw: input.target.folders.raw, targetDirectory: input.targetDirectory }).pipe(
    Effect.mapError(() => failure("Choose a raw folder outside every Git repository"))
  )
  return paths.join(raw, "introspection.json")
})

/**
 * Read the target's introspection record, if one is kept.
 *
 * @category programs
 */
export const keptIntrospection = Effect.fn("Map.keptIntrospection")(function* (input: {
  readonly target: Target
  readonly targetDirectory: string
}): Effect.fn.Return<
  O.Option<{ readonly file: string; readonly record: IntrospectionRecord }>,
  IntrospectError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const file = yield* recordFile(input)
  const unreadable = () => failure("Inspect the unreadable introspection record at " + file)
  if (!(yield* fs.exists(file).pipe(Effect.mapError(unreadable)))) return O.none()
  const text = yield* fs.readFileString(file).pipe(Effect.mapError(unreadable))
  const record = yield* IntrospectionFile.decodeEffect(text).pipe(Effect.mapError(unreadable))
  return O.some({ file, record })
})

/** The schema in a successful answer, or the GraphQL errors that refused it. */
const answeredSchema = (decoded: {
  readonly data?: S.JsonObject | null
  readonly errors?: ReadonlyArray<{ readonly message: string }>
}): Result.Result<S.JsonObject, ReadonlyArray<string>> => {
  const errors = A.map(decoded.errors ?? [], (error) => error.message)
  if (A.isReadonlyArrayNonEmpty(errors)) return Result.fail(errors)
  const data = O.fromNullishOr(decoded.data)
  return O.isSome(data) && Result.isSuccess(clientSchema(data.value))
    ? Result.succeed(data.value)
    : Result.fail(["The answer holds no GraphQL schema"])
}

const outcome = Effect.fn("Map.introspectionOutcome")(function* (input: {
  readonly endpoint: string
  readonly status: number
  readonly text: string
}): Effect.fn.Return<IntrospectionRecord> {
  const now = yield* DateTime.now
  const date = DateTime.formatIso(now)
  const { endpoint, status } = input
  const refused = (errors: ReadonlyArray<string>) =>
    IntrospectionRecord.cases.Refused.make({ endpoint, date, status, errors })
  if (!Num.between({ minimum: 200, maximum: 299 })(status)) return refused([])
  const decoded = yield* AnswerFromJson.decodeEffect(input.text).pipe(Effect.option)
  if (O.isNone(decoded)) return refused(["The answer is not GraphQL JSON"])
  return Result.match(answeredSchema(decoded.value), {
    onFailure: refused,
    onSuccess: (schema) => IntrospectionRecord.cases.Kept.make({ endpoint, date, schema })
  })
})

/**
 * Send the one introspection request a target may receive, and keep what came back.
 *
 * **Details**
 *
 * A kept record of any kind means no request is sent. The `Sent` record is written exclusively before the request
 * leaves, so two runs cannot both send. The answer replaces it: `Kept` with the schema, `Refused` for an HTTP error
 * or GraphQL errors, `Unanswered` when no answer came. Nothing is retried. A token is read through a reference the
 * target lists and is sent only as the bearer token of this one request.
 *
 * @category programs
 */
export const introspect = Effect.fn("Map.introspect")(function* (input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly endpoint: O.Option<string>
  readonly token: O.Option<string>
}): Effect.fn.Return<
  { readonly file: string; readonly record: IntrospectionRecord },
  IntrospectError,
  FileSystem.FileSystem | Path.Path | HttpClient.HttpClient | SecretReader
> {
  const fs = yield* FileSystem.FileSystem
  const url = yield* Result.match(introspectionEndpoint(input), {
    onFailure: (message) => Effect.fail(failure(message)),
    onSuccess: Effect.succeed
  })
  const endpoint = url.href
  const kept = yield* keptIntrospection(input)
  if (O.isSome(kept))
    return yield* failure(
      "An introspection record (" +
        recordKind(kept.value.record) +
        ", " +
        kept.value.record.date +
        ") is kept at " +
        kept.value.file +
        "; no request was sent"
    )
  if (O.isSome(input.token) && !A.contains(input.target.secrets, input.token.value))
    return yield* failure("The token reference is not one of the target's secrets")
  const reader = yield* SecretReader
  const token = yield* input.token.pipe(
    O.map(reader.read),
    Effect.transposeOption,
    Effect.mapError((error) => failure(error.message))
  )
  const file = yield* recordFile(input)
  const write = ({
    record,
    flag,
    path
  }: {
    readonly record: IntrospectionRecord
    readonly flag: "wx" | "w"
    readonly path: string
  }) =>
    IntrospectionFile.encodeEffect(record).pipe(
      Effect.flatMap((text) => fs.writeFileString(path, text, { flag, mode: 0o600 })),
      Effect.mapError(() => failure("Could not keep the introspection record at " + file))
    )
  const now = yield* DateTime.now
  const date = DateTime.formatIso(now)
  yield* write({ record: IntrospectionRecord.cases.Sent.make({ endpoint, date }), flag: "wx", path: file })
  const query = yield* QueryFromJson.encodeEffect({ query: G.getIntrospectionQuery() }).pipe(
    Effect.mapError(() => failure("Could not encode the introspection request"))
  )
  const request = HttpClientRequest.post(url).pipe(
    HttpClientRequest.bodyText(query, "application/json"),
    HttpClientRequest.acceptJson,
    (prepared) =>
      O.match(token, { onNone: () => prepared, onSome: (value) => HttpClientRequest.bearerToken(prepared, value) })
  )
  const client = yield* HttpClient.HttpClient
  const reply = yield* client.execute(request).pipe(
    Effect.flatMap((response) => Effect.map(response.text, (text) => ({ status: response.status, text }))),
    Effect.timeout("30 seconds"),
    Effect.option
  )
  const record = yield* O.match(reply, {
    onNone: () =>
      Effect.map(DateTime.now, (now) =>
        IntrospectionRecord.cases.Unanswered.make({ endpoint, date: DateTime.formatIso(now) })
      ),
    onSome: (answered) => outcome({ endpoint, ...answered })
  })
  const next = file + ".next"
  yield* write({ record, flag: "w", path: next })
  yield* fs
    .rename(next, file)
    .pipe(Effect.mapError(() => failure("Could not keep the introspection record at " + file)))
  return { file, record }
})

export declare namespace IntrospectError {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link IntrospectError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "IntrospectError"
    readonly message: string
  }
}
