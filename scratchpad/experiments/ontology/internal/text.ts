/**
 * Schema-first text normalization and JSON codec boundaries for the ontology experiment.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { OntologyDefect } from "./defect.ts"
import { $I } from "./identity.ts"

/**
 * A JSON-encoded string decoded to an unknown value.
 *
 * @category schemas
 */
export const JsonText = S.fromJsonString(S.Unknown).pipe(
  $I.annotate("JsonText", { description: "A JSON-encoded string decoded to an unknown value." })
)

export type JsonText = typeof JsonText.Type

export declare namespace JsonText {
  /**
   * The encoded JSON string type accepted by `JsonText`.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Text normalized to lowercase through `SchemaTransformation.toLowerCase`.
 *
 * @category schemas
 */
export const LowercaseText = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.toLowerCase()),
  $I.annotate("LowercaseText", { description: "Text normalized to lowercase through a schema transformation." })
)

export type LowercaseText = typeof LowercaseText.Type

export declare namespace LowercaseText {
  /**
   * The encoded string type accepted by `LowercaseText`.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Text with outer whitespace removed through `SchemaTransformation.trim`.
 *
 * @category schemas
 */
export const TrimmedText = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.trim()),
  $I.annotate("TrimmedText", { description: "Text with outer whitespace removed through a schema transformation." })
)

export type TrimmedText = typeof TrimmedText.Type

export declare namespace TrimmedText {
  /**
   * The encoded string type accepted by `TrimmedText`.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Encodes an unknown value to a JSON string, returning `fallback` when encoding fails.
 *
 * @category encoding
 */
export const encodeJsonOr = (input: { readonly value: unknown; readonly fallback: string }): string =>
  Result.match(S.encodeUnknownResult(JsonText)(input.value), {
    onFailure: () => input.fallback,
    onSuccess: (encoded) => encoded
  })

/**
 * Decodes a JSON text value or returns the raw string if it is not valid JSON.
 *
 * @category decoding
 */
export const decodeJsonOrRaw = (value: string): unknown =>
  Result.match(S.decodeResult(JsonText)(value), {
    onFailure: () => value,
    onSuccess: (decoded) => decoded
  })

/**
 * Lowercases text via `LowercaseText` and replaces pattern matches inside the text.
 *
 * @category formatting
 */
export const toLowercaseSanitized = (input: {
  readonly text: string
  readonly pattern: RegExp
  readonly replacement: string
}): string => {
  const replace = Str.replaceAll(input.pattern, input.replacement)
  return Result.match(S.decodeResult(LowercaseText)(input.text), {
    onFailure: () => replace(input.text),
    onSuccess: replace
  })
}

/**
 * Decodes lowercase text in Effect form.
 *
 * @category decoding
 */
export const decodeLowercase = Effect.fn("Ontology.decodeLowercase")(function* (
  text: string
): Effect.fn.Return<string> {
  return yield* S.decodeEffect(LowercaseText)(text).pipe(
    Effect.catch((cause) =>
      Effect.die(OntologyDefect.make({ message: "LowercaseText failed to decode a string.", cause: O.some(cause) }))
    )
  )
})

/**
 * Decodes trimmed text in Effect form.
 *
 * @category decoding
 */
export const decodeTrimmed = Effect.fn("Ontology.decodeTrimmed")(function* (text: string): Effect.fn.Return<string> {
  return yield* S.decodeEffect(TrimmedText)(text).pipe(
    Effect.catch((cause) =>
      Effect.die(OntologyDefect.make({ message: "TrimmedText failed to decode a string.", cause: O.some(cause) }))
    )
  )
})
