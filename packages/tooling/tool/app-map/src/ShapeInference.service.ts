/**
 * The two inferring tools behind `map shapes`: quicktype writes a JSON Schema for the bodies of one part of one
 * route, har-to-openapi writes an OpenAPI document for the HTTP routes of a capture. Neither sends a request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { generateSpec } from "har-to-openapi"
import { InputData, jsonInputForTargetLanguage, quicktype } from "quicktype-core"

import { JsonValue, UnknownValue } from "@beep/schema/Wire"

import { ShapeInferenceFailed } from "./Shapes.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Infer shapes from captured bodies, with no request to anyone.
 *
 * @category services
 */
export interface ShapeInferenceShape {
  /** A JSON Schema document for bodies already known to be JSON text, its root named `name`. */
  readonly jsonSchema: (input: {
    readonly name: string
    readonly samples: A.NonEmptyReadonlyArray<string>
  }) => Effect.Effect<S.Json, ShapeInferenceFailed>
  /** One OpenAPI 3.1 document for every exchange of an HTTP archive, as one server. */
  readonly openApi: (har: S.JsonObject) => Effect.Effect<S.JsonObject, ShapeInferenceFailed>
}

const toObject = S.decodeEffect(S.fromJsonString(S.JsonObject))
type HarInput = Parameters<typeof generateSpec>[0]
const isHar = (value: S.JsonObject): value is S.JsonObject & HarInput => P.hasProperty(value.log, "entries")

const failed = (tool: ShapeInferenceFailed["tool"]) => (cause: unknown) => {
  const said = Formatter.format(cause)
  return ShapeInferenceFailed.make({
    tool,
    reason: Str.isNonEmpty(said) ? Str.slice(0, 300)(said) : "it gave no reason"
  })
}

const jsonSchema: ShapeInferenceShape["jsonSchema"] = Effect.fnUntraced(function* ({
  name,
  samples
}): Effect.fn.Return<S.Json, ShapeInferenceFailed> {
  const source = jsonInputForTargetLanguage("schema")
  yield* Effect.tryPromise({ try: () => source.addSource({ name, samples: [...samples] }), catch: failed("quicktype") })
  const inputData = new InputData()
  inputData.addInput(source)
  const result = yield* Effect.tryPromise({
    try: () => quicktype({ inputData, lang: "schema", alphabetizeProperties: true, combineClasses: false }),
    catch: failed("quicktype")
  })
  const lines = result.lines
  return yield* Effect.fromResult(JsonValue.FromJson.decodeResult(A.join(lines, "\n"))).pipe(
    Effect.mapError(failed("quicktype"))
  )
})

const openApi: ShapeInferenceShape["openApi"] = Effect.fnUntraced(function* (
  har: S.JsonObject
): Effect.fn.Return<S.JsonObject, ShapeInferenceFailed> {
  if (!isHar(har))
    return yield* ShapeInferenceFailed.make({ tool: "har-to-openapi", reason: "the archive has no log entries" })
  const result = yield* Effect.tryPromise({
    try: () =>
      generateSpec(har, {
        forceAllRequestsInSameSpec: true,
        openapiVersion: "3.1.0",
        requiredness: "observed",
        examples: "none",
        guessAuthenticationHeaders: false,
        relaxedContentTypeJsonParse: false,
        infoTitle: "Captured API",
        infoVersion: "0.0.0",
        infoDescription: "Inferred by map shapes from a scrubbed capture"
      }),
    catch: failed("har-to-openapi")
  })
  // The document as JSON text holds it: a key whose value is undefined is left out, as JSON leaves it out.
  const text = yield* UnknownValue.FromJson.encodeUnknownEffect(result.spec).pipe(
    Effect.mapError(failed("har-to-openapi"))
  )
  return yield* toObject(text).pipe(Effect.mapError(failed("har-to-openapi")))
})

/**
 * quicktype and har-to-openapi, each in this process.
 *
 * @category services
 */
export class ShapeInference extends Context.Service<ShapeInference, ShapeInferenceShape>()($I.id("ShapeInference")) {
  /** The pinned tools: quicktype-core 26.0.0 and har-to-openapi 3.0.1. */
  static readonly layer: Layer.Layer<ShapeInference> = Layer.succeed(
    ShapeInference,
    ShapeInference.of({ jsonSchema, openApi })
  )
}
