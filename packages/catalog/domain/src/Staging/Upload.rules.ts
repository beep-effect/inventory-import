/**
 * A file on its way to the server: the states the screen shows while it is read and saved, and the rules for the
 * pieces it travels in. The one thing a reader must not break: an upload is not an import. Its rows are kept apart
 * until every piece has arrived and been checked, and only then become an import, whole, in one step; a cancelled or
 * failed upload never leaves rows anyone could confirm.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { UnknownValue } from "@beep/schema/Wire"

import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { FileProblem, fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"

import type { Pieces, TextSize } from "./Pieces.rules.ts"
import { cutPieces, sizeAlone, textSize } from "./Pieces.rules.ts"

/**
 * The most characters of JSON one stored chunk may hold. A file is cut into chunks within it; only a row longer than
 * this on its own is refused, with words that say its cells are too long.
 *
 * @category constants
 */
export const maxChunkChars = 1_500_000

/**
 * The most bytes of UTF-8 one stored value may hold: D1's limit on a string, counted on the text that is bound.
 *
 * @category constants
 */
export const maxChunkBytes = ByteSize.toNumberUnsafe(ByteSize.megabytes(2))

/**
 * Whether a text of this size fits one stored value: within `maxChunkChars` characters and `maxChunkBytes` bytes. The
 * reader cuts by it and the server refuses by it, so a chunk the reader made is one the server stores.
 *
 * **Example** (Few characters, too many bytes)
 *
 * ```ts
 * import { fitsStored } from "@inventory/catalog-domain/Staging/Upload.rules"
 *
 * fitsStored({ chars: 700_000, bytes: 2_000_000 }) // => true
 * fitsStored({ chars: 700_000, bytes: 2_100_000 }) // => false
 * ```
 *
 * @category predicates
 */
export const fitsStored = ({ chars, bytes }: TextSize): boolean => chars <= maxChunkChars && bytes <= maxChunkBytes

/**
 * An upload that began this long ago and is still unfinished ends: its record expires and its pieces are deleted.
 *
 * @category constants
 */
export const abandonedAfter = Duration.hours(1)

/**
 * How many rows a CSV probably has, from how far its text has been read: never fewer than the rows already read, and
 * exactly those rows once all the text has been read.
 *
 * **Example** (Estimating row count after reading a quarter of the file)
 *
 * ```ts
 * import { rowsAbout } from "@inventory/catalog-domain/Staging/Upload.rules"
 *
 * rowsAbout({ rowsRead: 12400, charsRead: 1_100_000, charsTotal: 4_400_000 })
 * // => 49600
 * ```
 *
 * @category getters
 */
export const rowsAbout = (input: {
  readonly rowsRead: number
  readonly charsRead: number
  readonly charsTotal: number
}) =>
  input.charsRead <= 0 || input.charsRead >= input.charsTotal
    ? input.rowsRead
    : Math.max(input.rowsRead, Math.round((input.rowsRead * input.charsTotal) / input.charsRead))

/**
 * Rows the server holds: the pieces it acknowledged, each counted once however often it was sent, so a piece sent
 * again after a lost answer never counts twice.
 *
 * **Example** (Counting each acknowledged chunk once)
 *
 * ```ts
 * import { savedRows } from "@inventory/catalog-domain/Staging/Upload.rules"
 *
 * savedRows({ chunkSizes: [500, 500, 200], acknowledged: [0, 0, 2] })
 * // => 700
 * ```
 *
 * @category getters
 */
export const savedRows = (input: {
  readonly chunkSizes: ReadonlyArray<number>
  readonly acknowledged: ReadonlyArray<number>
}): number =>
  Num.sumAll(
    A.filterMap(
      A.dedupe(input.acknowledged),
      Filter.fromPredicateOption((seq) => A.get(input.chunkSizes, seq))
    )
  )

const rowTexts = S.encodeEffect(S.Array(UnknownValue.FromJson))

/**
 * The rows of a staged file in the pieces they travel and are stored in, in order, or none when one row alone is too
 * long to store.
 *
 * **Details**
 *
 * `rows` are in their wire form, the form that is measured and stored. A piece ends at 500 rows, or before the row
 * that would make it too long for one stored value (`fitsStored`), so a file with many filled columns travels in more
 * pieces of fewer rows. Never take a row's piece from its number.
 *
 * **Example** (Short rows go 500 to a piece)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
 *
 * const rows = A.makeBy(1200, (index) => ({ rowNumber: index + 2, cells: [] }))
 * const chunks = O.getOrThrow(await Effect.runPromise(uploadChunks({ rows })))
 * A.map(chunks, (chunk) => chunk.length) // => [500, 500, 200]
 * A.map(chunks, (chunk) => chunk[0]?.rowNumber) // => [2, 502, 1002]
 * ```
 *
 * @category converting
 */
export const uploadChunks = Effect.fnUntraced(function* (input: {
  readonly rows: ReadonlyArray<StagedRow.Encoded>
}): Effect.fn.Return<O.Option<Pieces<StagedRow.Encoded>>, S.SchemaError> {
  const { rows } = input
  const texts = yield* rowTexts(rows)
  const sizes = A.map(texts, textSize)
  if (!A.every(sizes, (size) => fitsStored(sizeAlone(size)))) return O.none()
  return O.some(cutPieces({ values: rows, sizes, most: chunkRows, fits: fitsStored }))
})

/**
 * Why the pieces that arrived do not make the whole file, as a `FileProblem`, or none when they do: every piece from
 * 0 to `chunkCount - 1` once, the rows adding up to `rowCount`, and row numbers rising from one piece to the next (a
 * row sent twice, in two pieces, would otherwise become two rows).
 *
 * **Details**
 *
 * `chunkProblem({ fileName: "items.csv", rowCount: 2, chunkCount: 2, chunks: [{ seq: 0, rows: [{ rowNumber: 2 }] }] })`
 * O.some of the problem "Part of \"items.csv\" did not reach the server."
 *
 * **Example** (Accept the complete upload and detect a missing chunk)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { chunkProblem } from "@inventory/catalog-domain/Staging/Upload.rules"
 *
 * const fileName = "items.csv"
 * const complete = [{ seq: 0, rows: [{ rowNumber: 2 }, { rowNumber: 3 }] }]
 * const partial = [{ seq: 0, rows: [{ rowNumber: 2 }] }]
 *
 * chunkProblem({ fileName, rowCount: 2, chunkCount: 1, chunks: complete }) // => O.none()
 * const problem = chunkProblem({ fileName, rowCount: 2, chunkCount: 2, chunks: partial })
 * O.isSome(problem) && problem.value.problem
 * // => 'Part of "items.csv" did not reach the server.'
 * ```
 *
 * @category getters
 */
export const chunkProblem = (input: {
  readonly fileName: string
  readonly rowCount: number
  readonly chunkCount: number
  readonly chunks: ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<{ readonly rowNumber: number }> }>
}): O.Option<FileProblem> => {
  const { fileName, rowCount, chunkCount, chunks } = input
  const missing = O.some(fileProblem.Incomplete({ fileName, how: "Missing" }))
  if (chunks.length !== chunkCount) return missing
  if (!A.every(chunks, (chunk, index) => chunk.seq === index)) return missing
  const rows = A.flatMap(chunks, (chunk) => chunk.rows)
  if (rows.length !== rowCount) return missing
  const rising = A.every(A.zip(rows, A.drop(rows, 1)), ([before, row]) => before.rowNumber < row.rowNumber)
  return rising ? O.none() : O.some(fileProblem.Incomplete({ fileName, how: "Order" }))
}
