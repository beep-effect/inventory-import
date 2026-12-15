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
import * as O from "effect/Option"
import * as S from "effect/Schema"

/**
 * The most bytes of UTF-8 D1 holds in one value (its limit on a string), as `utf8Bytes` counts them.
 *
 * @category constants
 */
export const valueBytes = 2_000_000

/**
 * The most bytes a piece of several values has: half of what D1 takes in one. A value longer on its own goes alone.
 *
 * @category constants
 */
export const pieceBytes = valueBytes / 2

const encoder = new TextEncoder()

/**
 * How many bytes of UTF-8 a text is, as D1 counts it.
 *
 * **Example** (How many bytes of UTF-8 a text is, as D1 counts it)
 *
 * ```ts
 * import { utf8Bytes } from "./pieces.ts"
 *
 * utf8Bytes("ø 3 mm, 5 €") // => 14
 * ```
 *
 * @category getters
 */
export const utf8Bytes = (text: string): number => encoder.encode(text).length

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

/**
 * The pieces a list travels in, each one value or more.
 *
 * @category models
 */
export type Pieces<Value> = ReadonlyArray<A.NonEmptyReadonlyArray<Value>>

// The brackets of an empty piece; each value adds its bytes, and a comma before it when it is not the first.
const emptyWeight = 2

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
    Effect.map(S.encodeEffect(cut.of.pipe(S.fromJsonString, S.Array))(values), (texts) => {
      const length = Math.min(values.length, texts.length)
      // Carry the first value of the next piece so its encoded bytes are measured only once.
      return A.unfold({ start: 0, firstBytes: O.none<number>() }, ({ start, firstBytes }) => {
        if (start >= length) return O.none()
        let weight = emptyWeight + (O.isSome(firstBytes) ? firstBytes.value : utf8Bytes(A.getUnsafe(texts, start)))
        let end = start + 1
        for (; end < length; end += 1) {
          if (end - start >= cut.most) break
          const bytes = utf8Bytes(A.getUnsafe(texts, end))
          if (weight + 1 + bytes > pieceBytes) {
            return O.some([
              A.makeBy(end - start, (index) => A.getUnsafe(values, start + index)),
              { start: end, firstBytes: O.some(bytes) }
            ])
          }
          weight += 1 + bytes
        }
        return O.some([
          A.makeBy(end - start, (index) => A.getUnsafe(values, start + index)),
          { start: end, firstBytes: O.none() }
        ])
      })
    })
)
