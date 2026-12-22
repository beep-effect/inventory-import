/**
 * Where an item is in the file, read from its row id and written back as the same text. The one thing not to break:
 * a row id's text reads into its row's number and part, and writes back byte for byte.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Tuple from "effect/Tuple"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { RowNumber } from "./RowNumber.value.ts"

/**
 * Which item of a row that holds several: from 1
 *
 * **Details**
 *
 * The part of a row that holds several items: from 1, and no higher than a row id can carry.
 *
 * @see {@link RowPart.Encoded} for the row part supplied as a number
 * @category models
 */
export const RowPart = S.Int.check(S.isBetween({ minimum: 1, maximum: 9999 })).pipe(
  $I.annotate("RowPart", {
    description: "Which item of a row that holds several: from 1",
    examples: [2]
  })
)
export type RowPart = typeof RowPart.Type
export declare namespace RowPart {
  /**
   * The encoded value of `RowPart`, written out.
   *
   * @see {@link RowPart} for the schema that checks the row part supplied as a number
   * @category models
   */
  export type Encoded = number
}

// A row's number and an item's part as a row id writes them: digits with no leading 0, read as numbers.
const rowNumberText = S.String.check(S.isPattern(/^[1-9][0-9]{0,6}$/)).pipe(
  S.decodeTo(S.FiniteFromString),
  S.decodeTo(RowNumber)
)
const partText = S.String.check(S.isPattern(/^[1-9][0-9]{0,3}$/)).pipe(
  S.decodeTo(S.FiniteFromString),
  S.decodeTo(RowPart)
)

/**
 * A row id read into its row's number and, for one item of several, its part
 *
 * **Details**
 *
 * A row id read into its parts: `row-` and the row's number ("row-56"), then `.` and the part when the row holds
 * several items ("row-8.2"). It reads exactly the texts `rowIdPattern` passes.
 *
 * @see {@link RowIdParts.Encoded} for the two supported `row-` identifier forms
 * @category models
 */
export const RowIdParts = S.Union([
  S.TemplateLiteralParser(["row-", rowNumberText]),
  S.TemplateLiteralParser(["row-", rowNumberText, ".", partText])
]).pipe(
  $I.annotate("RowIdParts", {
    description: "A row id read into its row's number and, for one item of several, its part"
  })
)
export type RowIdParts = typeof RowIdParts.Type
export declare namespace RowIdParts {
  /**
   * `RowIdParts` on the wire: the row id's text.
   *
   * @see {@link RowIdParts} for the schema that checks the two supported `row-` identifier forms
   * @category models
   */
  export type Encoded = `row-${string}` | `row-${string}.${string}`
}

/**
 * Where an item is in the file: its row's number, and its part when the row holds several
 *
 * **Details**
 *
 * Where an item is in the file: its row's number, and its part when the row holds several items.
 *
 * @see {@link RowPosition.Encoded} for the `rowNumber` and `part` fields
 * @category models
 */
export class RowPosition extends S.Opaque<RowPosition, { readonly brand: unique symbol }>()(
  S.Struct({
    rowNumber: RowNumber,
    part: S.Option(RowPart).pipe(S.annotateKey({ description: "Which item of the row; none for a row of one item" }))
  }).pipe(
    $I.annotate("RowPosition", {
      description: "Where an item is in the file: its row's number, and its part when the row holds several"
    })
  )
) {}
export declare namespace RowPosition {
  /**
   * `RowPosition` in memory: the same fields.
   *
   * @see {@link RowPosition} for the schema that checks the `rowNumber` and `part` fields
   * @category models
   */
  export interface Encoded {
    readonly rowNumber: number
    readonly part: O.Option<number>
  }
}

/**
 * A row id's text read as where its item is in the file
 *
 * **Details**
 *
 * A row id's text read as the place of its item in the file, and written back as the same text: "row-56" is row 56
 * with no part, "row-8.2" is the second item of row 8.
 *
 * The codec reads {@link RowIdParts} and returns a {@link RowPosition}.
 *
 * @see {@link RowPositionFromRowId.Encoded} for the row identifier text before decoding
 * @category models
 */
export const RowPositionFromRowId = RowIdParts.pipe(
  S.decodeTo(RowPosition, {
    decode: SchemaGetter.transform((parts) => ({
      rowNumber: parts[1],
      part: O.filter(A.get(parts, 3), P.isNumber)
    })),
    encode: SchemaGetter.transform(({ rowNumber, part }) =>
      O.match(part, {
        onNone: (): RowIdParts => Tuple.make("row-", rowNumber),
        onSome: (item): RowIdParts => Tuple.make("row-", rowNumber, ".", item)
      })
    )
  }),
  $I.annotate("RowPositionFromRowId", {
    description: "A row id's text read as where its item is in the file"
  }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type RowPositionFromRowId = typeof RowPositionFromRowId.Type
export declare namespace RowPositionFromRowId {
  /**
   * `RowPositionFromRowId` on the wire: the row id's text.
   *
   * @see {@link RowPositionFromRowId} for how the codec locates the row from {@link RowIdParts.Encoded}
   * @category models
   */
  export type Encoded = RowIdParts.Encoded
}
