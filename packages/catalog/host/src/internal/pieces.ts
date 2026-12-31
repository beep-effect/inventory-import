/**
 * How a long list travels to D1: as JSON arrays, each one bound value that a statement reads with json_each. D1 holds
 * at most 2 MB in a value and counts it in bytes of UTF-8, of the JSON as it is bound: an "é" is two bytes, a quote in a
 * decision (JSON inside JSON) is escaped twice and is four. The one thing not to break: a piece is cut by the bytes it
 * really has, measured on the text that is bound, never by the length of what went into it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { SQL } from "drizzle-orm"
import { sql } from "drizzle-orm"

import type { Pieces } from "@inventory/catalog-domain/Staging/Pieces.rules"
import { cutPieces, textSize } from "@inventory/catalog-domain/Staging/Pieces.rules"
import { maxChunkBytes } from "@inventory/catalog-domain/Staging/Upload.rules"

// The most bytes a piece of several values has: half of what D1 takes in one. A value longer on its own goes alone.
const pieceBytes = maxChunkBytes / 2

/**
 * A piece of a list as one bound value: a JSON array of one value or more, each encoded by `of`. A statement's request
 * holds the values themselves; encoding the request writes the text json_each reads, so every value in it is one `of`
 * accepts.
 *
 * **Example** (Binding several items in one JSON parameter)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { piece } from "./pieces.ts"
 *
 * const items = piece(S.Struct({ sku: S.String }))
 * await Effect.runPromise(S.encodeEffect(items)([{ sku: "AAT-7076" }]))
 * // => '[{"sku":"AAT-7076"}]'
 * ```
 *
 * @category combinators
 */
export const piece = <Value, Wire>(of: S.Codec<Value, Wire>) => of.pipe(S.NonEmptyArray, S.fromJsonString)

/**
 * How a list is cut: the codec each value is written by, and the most values a piece holds.
 *
 * @category models
 */
export interface PieceCut<Value, Wire> {
  readonly of: S.Codec<Value, Wire>
  readonly most: number
}

// Each column read from its key in one JSON value of a piece (`of`, as the statement names that value), as a value to
// write.
const fromJson = <Column extends string>(input: {
  readonly of: string
  readonly keys: R.ReadonlyRecord<Column, string>
}): Record<Column, SQL> => R.map(input.keys, (key) => sql`json_extract(${sql.raw(input.of)}, ${sql.raw(`'$.${key}'`)})`)

/**
 * Each column read from its key in one JSON value of a piece (`of`, as the statement names that value), as the fields of
 * a select, each under its column's name.
 *
 * @category converting
 */
export const fieldsFromJson = <Column extends string>(input: {
  readonly of: string
  readonly keys: R.ReadonlyRecord<Column, string>
}): Record<Column, SQL.Aliased> => R.map(fromJson(input), (value, column) => value.as(column))

/**
 * Cuts a list into the pieces it travels in, in order: at most `most` values and `pieceBytes` bytes of JSON each (a
 * value longer on its own goes alone), measured on the text each value is encoded as.
 *
 * @category converting
 */
export const jsonPieces: {
  /**
   * Data-last: choose the cut before supplying the list.
   *
   * **Example** (Reusing a one-item cut)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { jsonPieces } from "./pieces.ts"
   *
   * const pieces = await Effect.runPromise(jsonPieces({ of: S.String, most: 1 })(["a", "b"]))
   * pieces
   * // => [["a"], ["b"]]
   * ```
   */
  <Value, Wire>(
    cut: PieceCut<Value, Wire>
  ): (values: ReadonlyArray<Value>) => Effect.Effect<Pieces<Value>, S.SchemaError>
  /**
   * Data-first: supply the list and its cut together.
   *
   * **Example** (Keeping a short list together)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { jsonPieces } from "./pieces.ts"
   *
   * const pieces = await Effect.runPromise(jsonPieces(["a", "b"], { of: S.String, most: 2 }))
   * pieces
   * // => [["a", "b"]]
   * ```
   */
  <Value, Wire>(values: ReadonlyArray<Value>, cut: PieceCut<Value, Wire>): Effect.Effect<Pieces<Value>, S.SchemaError>
} = dual(
  2,
  <Value, Wire>(
    values: ReadonlyArray<Value>,
    cut: PieceCut<Value, Wire>
  ): Effect.Effect<Pieces<Value>, S.SchemaError> =>
    Effect.map(S.encodeEffect(cut.of.pipe(S.fromJsonString, S.Array))(values), (texts) =>
      cutPieces({ values, sizes: A.map(texts, textSize), most: cut.most, fits: ({ bytes }) => bytes <= pieceBytes })
    )
)
