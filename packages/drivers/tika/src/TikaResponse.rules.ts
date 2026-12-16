/**
 * Reading of Apache Tika's JSON metadata responses (`-J` and `/rmeta/text`).
 *
 * **Details**
 *
 * Tika answers with an array of metadata records, the first for the source itself and the rest for embedded
 * documents. The driver reads the first record: its `X-TIKA:content` field is the text, and every other field is
 * metadata.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type { TikaError } from "./Tika.errors.ts"
import { TikaErrorOptions, makeTikaError } from "./Tika.errors.ts"
import { $I } from "./internal/identity.ts"

const tikaContentKey = "X-TIKA:content"

/**
 * Trim-normalized text emitted from the Apache Tika JSON content field.
 *
 * **Example** (Trim the content field)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { TikaContentText } from "@beep/tika/TikaResponse"
 *
 * TikaContentText.decodeUnknownOption("  hello \n") // => O.some("hello")
 * O.isNone(TikaContentText.decodeUnknownOption(42)) // => true
 * ```
 *
 * @see {@link TikaContentText.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const TikaContentText = S.Trim.pipe(
  $I.annotate("TikaContentText", {
    description: "Trim-normalized text emitted from the Apache Tika JSON content field."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type TikaContentText = typeof TikaContentText.Type

export declare namespace TikaContentText {
  /**
   * Encoded representation of {@link TikaContentText}: the text as Tika wrote it.
   *
   * @see {@link TikaContentText} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

const TikaJsonRows = S.Record(S.String, S.Unknown).pipe(
  S.Array,
  S.fromJsonString,
  $I.annotate("TikaJsonRows", {
    description: "The JSON text of a Tika metadata array: one record for the source, then one per embedded document."
  }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

const metadataValueToString = (value: unknown): O.Option<string> => {
  if (P.isString(value)) {
    return O.some(value)
  }
  if (A.isArray(value)) {
    const strings = A.filter(value, P.isString)
    return A.isReadonlyArrayNonEmpty(strings) ? O.some(A.join(strings, "; ")) : O.none()
  }
  if (P.isNumber(value) || P.isBoolean(value)) {
    return O.some(`${value}`)
  }
  return O.none()
}

/**
 * Decode a Tika JSON metadata payload and read its first record, the one describing the source.
 *
 * **Details**
 *
 * A payload that is not a JSON array of records fails with `ResponseDecoding`; an empty array fails with
 * `ResponseDecoding` and the cause `empty tika -J array`.
 *
 * **Example** (Read the first record)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { decodeTikaResponseRecord } from "@beep/tika/TikaResponse"
 *
 * const record = Effect.runSync(decodeTikaResponseRecord('[{"Content-Type":"text/plain"}]'))
 * record["Content-Type"] // => "text/plain"
 * ```
 *
 * @category converting
 */
export const decodeTikaResponseRecord = (
  payload: string
): Effect.Effect<R.ReadonlyRecord<string, unknown>, TikaError> =>
  TikaJsonRows.decodeUnknownEffect(payload).pipe(
    Effect.mapError(() => makeTikaError("ResponseDecoding", TikaErrorOptions.make({}))),
    Effect.flatMap((rows) =>
      A.head(rows).pipe(
        Effect.fromOption(() =>
          makeTikaError("ResponseDecoding", TikaErrorOptions.make({ cause: "empty tika -J array" }))
        )
      )
    )
  )

/**
 * Read a Tika record's metadata as text, leaving out the content field.
 *
 * **Details**
 *
 * A text value is kept, a list keeps its text items joined with `; `, and a number or boolean is written out. Any
 * other value, and a list with no text items, is left out.
 *
 * **Example** (Flatten a record's metadata)
 *
 * ```ts
 * import { stringifyTikaMetadata } from "@beep/tika/TikaResponse"
 *
 * stringifyTikaMetadata({ "X-TIKA:content": "body", author: ["Ada", "Grace"], pages: 3 })
 * // => { author: "Ada; Grace", pages: "3" }
 * ```
 *
 * @category converting
 */
export const stringifyTikaMetadata = (record: R.ReadonlyRecord<string, unknown>): R.ReadonlyRecord<string, string> =>
  pipe(R.remove(record, tikaContentKey), R.map(metadataValueToString), R.getSomes)

/**
 * Read a Tika record's text from its content field, trimmed.
 *
 * **Details**
 *
 * The result is absent when the field is missing or is not text. Empty text after trimming is kept as empty text.
 *
 * **Example** (Read the content field)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { readTikaContentText } from "@beep/tika/TikaResponse"
 *
 * readTikaContentText({ "X-TIKA:content": " hello " }) // => O.some("hello")
 * O.isNone(readTikaContentText({})) // => true
 * ```
 *
 * @category getters
 */
export const readTikaContentText = (record: R.ReadonlyRecord<string, unknown>): O.Option<TikaContentText> =>
  pipe(R.get(record, tikaContentKey), O.flatMap(TikaContentText.decodeUnknownOption))
