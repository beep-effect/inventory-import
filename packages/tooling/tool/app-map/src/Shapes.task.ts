/**
 * Turn a saved, scrubbed capture into shapes: for each route of the target's API host and each part of the exchange,
 * a JSON Schema of its JSON bodies, inferred by quicktype, and the Effect v4 Schema module printed from it; for the
 * HTTP routes, one OpenAPI document by har-to-openapi. Everything is written to the target's map folder, which must
 * lie outside every Git repository. Nothing is sent anywhere.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { printEffectSchema } from "./EffectSchema.rules.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import { ShapeInference } from "./ShapeInference.service.ts"
import type { HarBody, ShapeInferenceFailed, ShapeRefused } from "./Shapes.schema.ts"
import { HarExchange, ShapeFiles, ShapesReport } from "./Shapes.schema.ts"
import { Target } from "./Target.schema.ts"

const bundleJson = S.fromJsonString(S.Struct({ har: S.String, streams: S.Array(S.String) }))
const archiveJson = S.fromJsonString(
  S.Struct({ log: S.StructWithRest(S.Struct({ entries: S.Array(S.JsonObject) }), [S.Record(S.String, S.Json)]) })
)
const jsonText = S.fromJsonString(S.Json)
const isJsonText = S.is(jsonText)
const prettyJson = S.encodeEffect(S.fromJsonString(S.Json, { space: 2 }))
const decodeExchange = S.decodeUnknownEffect(HarExchange)
const operationNamed = S.decodeOption(S.fromJsonString(S.Struct({ operationName: S.NonEmptyString })))
const isJsonMedia = (mimeType: string) => /\bjson\b/i.test(mimeType)
// An exchange of the API itself: whatever it sent was JSON, and it answered with JSON or with no body.
const isApiCall = (exchange: HarExchange): boolean => {
  const sent = exchange.request.postData
  const content = exchange.response.content
  const answered = O.isNone(content.text.pipe(O.filter(Str.isNonEmpty))) || isJsonMedia(content.mimeType)
  return answered && (O.isNone(sent) || isJsonMedia(sent.value.mimeType))
}

interface Body {
  readonly operation: string
  readonly part: ShapeFiles["part"]
  readonly text: string
}

// A sent or received body the archive kept as JSON text.
const jsonBody = (body: O.Option<HarBody>): O.Option<string> =>
  O.flatMap(body, (one) =>
    isJsonMedia(one.mimeType) && O.isNone(one.encoding) ? O.filter(one.text, isJsonText) : O.none()
  )

// The target's own route template for a path, such as /items/:id, or the path itself.
const routeOf =
  (target: Target) =>
  (path: string): string => {
    const segments = Str.split(path, "/")
    const templates = A.flatMap(target.rules, (rule) =>
      Target.address.guards.Http(rule.address) ? [rule.address.route] : []
    )
    const matches = (template: string) => {
      const parts = Str.split(template, "/")
      return (
        parts.length === segments.length &&
        A.every(A.zip(parts, segments), ([part, segment]) =>
          Str.startsWith(part, ":") ? Str.isNonEmpty(segment) : part === segment
        )
      )
    }
    return O.getOrElse(A.findFirst(templates, matches), () => path)
  }

// A PascalCase name from the words of an operation and its part, never empty and never starting with a digit.
const nameOf = (body: Pick<Body, "operation" | "part">): string => {
  const words = A.filter(Str.split(`${body.operation} ${body.part}`, /[^A-Za-z0-9]+/), Str.isNonEmpty)
  const name = A.join(
    A.map(words, (word) => Str.capitalize(Str.toLowerCase(word))),
    ""
  )
  return /^[A-Za-z]/.test(name) ? name : `Shape${name}`
}

const unique = (names: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.map(names, (name, index) => {
    const before = A.filter(A.take(names, index), (other) => other === name).length
    return before === 0 ? name : `${name}${before + 1}`
  })

/**
 * Write the shapes of one capture to the target's map folder and report what was written.
 *
 * **Details**
 *
 * The capture is an HTTP archive, or the bundle `map scrub` prints, whose `har` it reads. Only exchanges with the
 * target's API host count; their JSON bodies are grouped by method, route and, on a GraphQL path, operation name.
 *
 * @category programs
 */
export const writeShapes = Effect.fn("Map.writeShapes")(function* (input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly capture: string
}): Effect.fn.Return<
  ShapesReport,
  string | S.SchemaError | PlatformError.PlatformError | ShapeRefused | ShapeInferenceFailed,
  ShapeInference | FileSystem.FileSystem | Path.Path
> {
  const { target } = input
  const bundle = S.decodeOption(bundleJson)(input.capture)
  const harText = O.isSome(bundle) ? bundle.value.har : input.capture
  const archive = yield* S.decodeEffect(archiveJson)(harText).pipe(
    Effect.mapError(() => "The capture is not an HTTP archive or a scrubbed bundle.")
  )
  const entries = archive.log.entries
  const exchanges = yield* Effect.forEach(
    entries,
    (entry, index) =>
      decodeExchange(entry).pipe(Effect.mapError(() => `Entry ${index} of the capture is not an HTTP exchange.`)),
    { concurrency: 1 }
  )
  const onApi = A.flatMap(A.zip(entries, exchanges), ([entry, exchange]) => {
    const url = URL.parse(exchange.request.url)
    return url !== null && url.host === target.apiHost ? [{ entry, exchange, path: url.pathname }] : []
  })
  const route = routeOf(target)
  const bodies = A.flatMap(onApi, ({ exchange, path }): ReadonlyArray<Body> => {
    const sent = jsonBody(exchange.request.postData)
    const graphql = A.contains(target.graphqlPaths, path)
    const named = graphql ? O.flatMap(sent, operationNamed) : O.none()
    const operation = `${Str.toUpperCase(exchange.request.method)} ${route(path)}${O.isSome(named) ? ` ${named.value.operationName}` : ""}`
    const status = exchange.response.status
    const received = status >= 200 && status < 300 ? jsonBody(O.some(exchange.response.content)) : O.none()
    return [
      ...sent.pipe(
        A.fromOption,
        A.map((text): Body => ({ operation, part: "Request", text }))
      ),
      ...received.pipe(
        A.fromOption,
        A.map((text): Body => ({ operation, part: "Response", text }))
      )
    ]
  })
  const groups = R.toEntries(A.groupBy(bodies, (body) => `${body.operation}\n${body.part}`))
  const sorted = A.sort(
    groups,
    Order.mapInput(Order.String, ([key]: readonly [string, unknown]) => key)
  )
  const names = unique(A.map(sorted, ([, group]) => nameOf(A.headNonEmpty(group))))
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const folder = yield* externalDirectory({ raw: target.folders.map, targetDirectory: input.targetDirectory })
  const inference = yield* ShapeInference
  const shapes = yield* Effect.forEach(
    A.zip(sorted, names),
    Effect.fnUntraced(function* ([[, group], name]): Effect.fn.Return<
      ShapeFiles,
      ShapeRefused | ShapeInferenceFailed | S.SchemaError | PlatformError.PlatformError,
      FileSystem.FileSystem
    > {
      const first = A.headNonEmpty(group)
      const samples = A.map(group, (body) => body.text)
      const jsonSchema = yield* inference.jsonSchema({ name, samples })
      const printed = yield* printEffectSchema({
        name,
        about: `Effect Schemas for the ${Str.toLowerCase(first.part)} bodies of ${first.operation}.`,
        jsonSchema
      })
      const schemaFile = paths.join(folder, `${name}.schema.json`)
      const moduleFile = paths.join(folder, `${name}.ts`)
      yield* fs.writeFileString(schemaFile, `${yield* prettyJson(jsonSchema)}\n`, { mode: 0o600 })
      yield* fs.writeFileString(moduleFile, printed.text, { mode: 0o600 })
      return ShapeFiles.make({
        name,
        operation: first.operation,
        part: first.part,
        samples: group.length,
        jsonSchema: schemaFile,
        effectSchema: moduleFile
      })
    }),
    { concurrency: 1 }
  )
  const httpEntries = A.flatMap(onApi, ({ entry, exchange, path }) =>
    !A.contains(target.graphqlPaths, path) && isApiCall(exchange) ? [entry] : []
  )
  const openApiFile = paths.join(folder, "openapi.json")
  const httpArchive: S.JsonObject = { log: { ...archive.log, entries: httpEntries } }
  const openApi = A.isReadonlyArrayNonEmpty(httpEntries)
    ? yield* Effect.asSome(inference.openApi(httpArchive))
    : O.none<S.JsonObject>()
  if (O.isSome(openApi))
    yield* fs.writeFileString(openApiFile, `${yield* prettyJson(openApi.value)}\n`, { mode: 0o600 })
  const report = ShapesReport.make({
    target: target.id,
    folder,
    exchanges: entries.length,
    apiExchanges: onApi.length,
    shapes,
    openApi: O.as(openApi, openApiFile)
  })
  const encoded = yield* S.encodeEffect(S.fromJsonString(ShapesReport, { space: 2 }))(report)
  yield* fs.writeFileString(paths.join(folder, "shapes.json"), `${encoded}\n`, { mode: 0o600 })
  return report
})
