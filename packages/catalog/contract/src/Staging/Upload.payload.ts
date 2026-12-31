/**
 * An upload as the browser sends it: its start, its pieces, and what cancelling one answers. An upload is not an
 * import: its rows are kept apart until every piece has arrived, and only then become an import, in one step.
 *
 * @packageDocumentation
 */

import * as Num from "effect/Number"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { UploadKey } from "../values/UploadKey.id.ts"
import { maxStoredRows } from "./Staged.read.ts"
import { StagedRow } from "./values/StagedRow.value.ts"
import { UploadHead } from "./values/UploadHead.value.ts"

/**
 * Rows in one piece of an upload, and in one stored chunk of an import: the two are the same chunks.
 *
 * @category constants
 */
export const chunkRows = 500

/**
 * An unfinished upload was deleted, or there was none (it had finished, or was already gone)
 *
 * **Details**
 *
 * The two things cancelling an upload can come to.
 *
 * @see {@link UploadDiscardKind.Encoded} for the input alternatives `"Discarded"` and `"NothingToDiscard"`
 * @see {@link UploadDiscard} for the cases identified by these tags
 * @category models
 */
export const UploadDiscardKind = LiteralKit(["Discarded", "NothingToDiscard"]).pipe(
  $I.annotate("UploadDiscardKind", {
    description: "An unfinished upload was deleted, or there was none (it had finished, or was already gone)"
  })
)
export type UploadDiscardKind = typeof UploadDiscardKind.Type
export declare namespace UploadDiscardKind {
  /**
   * `UploadDiscardKind` on the wire.
   *
   * @see {@link UploadDiscardKind} for the schema that distinguishes the cases `"Discarded"` and `"NothingToDiscard"`
   * @category models
   */
  export type Encoded = "Discarded" | "NothingToDiscard"
}

class UploadDiscarded extends S.Opaque<UploadDiscarded, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Discarded") }).pipe(
    $I.annotate("UploadDiscarded", {
      description: "The unfinished upload and every piece that arrived were deleted"
    })
  )
) {}

class NothingToDiscard extends S.Opaque<NothingToDiscard, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NothingToDiscard") }).pipe(
    $I.annotate("NothingToDiscard", {
      description: "There was no unfinished upload: it had finished, or was already gone"
    })
  )
) {}

/**
 * Whether an unfinished upload was deleted
 *
 * **Details**
 *
 * What cancelling an upload came to.
 *
 * @see {@link UploadDiscard.Encoded} for the cases tagged `Discarded` and `NothingToDiscard`
 * @category models
 */
export const UploadDiscard = UploadDiscardKind.mapMembers(() => Tuple.make(UploadDiscarded, NothingToDiscard)).pipe(
  $I.annotate("UploadDiscard", { description: "Whether an unfinished upload was deleted" }),
  S.toTaggedUnion("kind")
)
export type UploadDiscard = typeof UploadDiscard.Type
export declare namespace UploadDiscard {
  /**
   * `UploadDiscard` on the wire.
   *
   * @see {@link UploadDiscard} for the schema that checks the cases tagged `Discarded` and `NothingToDiscard`
   * @category models
   */
  export type Encoded = { readonly kind: "Discarded" } | { readonly kind: "NothingToDiscard" }
}

/**
 * What cancelling an upload came to, from whether one was deleted.
 *
 * @category constructors
 */
export const uploadDiscard = (deleted: boolean): UploadDiscard =>
  deleted ? UploadDiscarded.make({}) : NothingToDiscard.make({})

class UploadStartWire extends S.Opaque<UploadStartWire, { readonly brand: unique symbol }>()(
  S.Struct({
    key: UploadKey.annotateKey({
      description:
        "Chosen by the browser for this one file: a begin sent again with the same key (a retry after a lost answer) " +
        "is the same upload, not a second one"
    }),
    head: UploadHead,
    rowCount: S.Int.check(S.isBetween({ minimum: 1, maximum: maxStoredRows })).annotateKey({
      description: `Data rows the pieces will carry in all: 1 to ${maxStoredRows}, as many as a stored import may hold. A file with more rows than one import takes is answered with a FileProblem`,
      examples: [13]
    }),
    chunkCount: S.Int.check(S.isBetween({ minimum: 1, maximum: maxStoredRows })).annotateKey({
      description: `Pieces that will follow, numbered from 0: each carries one row at least and ${chunkRows} at most, so never more pieces than rows, nor fewer than the rows need`,
      examples: [1]
    })
  })
    .check(
      // Named on `chunkCount`, so the 400 says which field: the pieces are what cannot carry the rows.
      S.makeFilter(
        (start) =>
          piecesCarry(start)
            ? true
            : {
                path: ["chunkCount"],
                issue: `${start.chunkCount} pieces cannot carry ${start.rowCount} rows: each carries one row at least and ${chunkRows} at most`
              },
        { representation: { id: "inventory/upload/piecesCarry", payload: { rowsPerPiece: chunkRows } } }
      )
    )
    .pipe(
      $I.annotate("UploadStartWire", {
        description: "The upload description and piece counts sent to start staging a file."
      })
    )
) {
  static readonly is = S.is(this)
}
// A start as plain values, not the wire class: what `UploadStart` decodes to, so a screen builds one as it is.
type UploadStartShape = S.Struct.Type<typeof UploadStartWire.fields>

/**
 * True when the pieces can carry the rows: each piece one row at least and `chunkRows` at most.
 *
 * **Example** (Checking that the upload can fill every chunk)
 *
 * ```ts
 * import { piecesCarry } from "@inventory/catalog-contract/Staging/Upload.payload"
 *
 * piecesCarry({ rowCount: 1200, chunkCount: 3 }) // => true
 * piecesCarry({ rowCount: 2, chunkCount: 3 }) // => false
 * ```
 *
 * @category predicates
 */
export const piecesCarry = (start: { readonly rowCount: number; readonly chunkCount: number }): boolean =>
  !Number.isNaN(start.rowCount) &&
  Num.between(start.chunkCount, { minimum: Math.ceil(start.rowCount / chunkRows), maximum: start.rowCount })

// What a generated start is drawn from: the rows, and how many a piece carries. The pieces are then counted, so every
// start generated is one whose pieces carry its rows.
class UploadStartSource extends S.Opaque<UploadStartSource, { readonly brand: unique symbol }>()(
  S.Struct({
    key: UploadStartWire.fields.key,
    head: UploadHead,
    rowCount: UploadStartWire.fields.rowCount,
    perPiece: S.Int.check(S.isBetween({ minimum: 1, maximum: chunkRows }))
  }).pipe(
    $I.annotate("UploadStartSource", {
      description: "The upload description and row count used to generate a start with consistent piece counts."
    })
  )
) {}

// The wire's own check already holds that the pieces carry the rows: the declaration is here for what it generates.
const PiecedStart = S.declare<UploadStartShape>(UploadStartWire.is).pipe(
  $I.annotate("PiecedStart", {
    description: "A start whose pieces can carry its rows",
    expected: `a start whose pieces each carry one row at least and ${chunkRows} at most`,
    toCodecArbitrary: () =>
      S.link<UploadStartShape>()(UploadStartSource, {
        decode: SchemaGetter.transform((source: UploadStartSource) => ({
          key: source.key,
          head: source.head,
          rowCount: source.rowCount,
          chunkCount: Math.ceil(source.rowCount / source.perPiece)
        })),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

/**
 * The start of an upload: the file without its rows, and how many rows will follow in how many pieces
 *
 * **Details**
 *
 * The start of an upload: the file without its rows, and how many rows will follow in how many pieces. A start whose
 * pieces cannot carry its rows (an empty piece, or one over `chunkRows`) is refused before anything is stored.
 *
 *
 *
 * @see {@link UploadStart.Encoded} for fields such as `key` and `head`
 * @category models
 */
export const UploadStart = UploadStartWire.pipe(
  S.decodeTo(PiecedStart),
  $I.annotate("UploadStart", {
    description: "The start of an upload: the file without its rows, and how many rows will follow in how many pieces"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    is: S.is(schema)
  }))
)
export type UploadStart = typeof UploadStart.Type
export declare namespace UploadStart {
  /**
   * `UploadStart` on the wire.
   *
   * @see {@link UploadStart} for the schema that checks fields such as `key` and `head`
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly head: UploadHead.Encoded
    readonly rowCount: number
    readonly chunkCount: number
  }
}

/**
 * One piece of an upload's rows, in file order
 *
 * **Details**
 *
 * One piece of an upload's rows, in file order. `seq` is its place; sending the same piece again stores nothing new,
 * so a piece whose answer was lost on the network can simply be sent again.
 *
 * @see {@link UploadChunk.Encoded} for the `seq` and `rows` fields
 * @category models
 */
export class UploadChunk extends S.Opaque<UploadChunk, { readonly brand: unique symbol }>()(
  S.Struct({
    seq: S.Int.check(S.isBetween({ minimum: 0, maximum: maxStoredRows - 1 })).annotateKey({
      description: "The piece's place in the file, from 0: sending a piece again with the same number stores it once",
      examples: [0]
    }),
    rows: S.Array(StagedRow)
      .check(S.isMinLength(1), S.isMaxLength(chunkRows))
      .annotateKey({ description: `The piece's rows, in file order: 1 to ${chunkRows}` })
  }).pipe($I.annotate("UploadChunk", { description: "One piece of an upload's rows, in file order" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace UploadChunk {
  /**
   * `UploadChunk` on the wire.
   *
   * @see {@link UploadChunk} for the schema that checks the `seq` and `rows` fields
   * @category models
   */
  export interface Encoded {
    readonly seq: number
    readonly rows: ReadonlyArray<StagedRow.Encoded>
  }
}
