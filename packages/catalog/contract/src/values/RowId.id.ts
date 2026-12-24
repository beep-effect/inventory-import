/**
 * The id of one item of a file: its row's number, and its part when the row holds several. Branded, so no other id
 * can stand in for it, and checked against its form, so a request cannot send an id no row could have.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * A row id's form: `row-` and the row's number, then `.` and the part when the row holds several items.
 *
 * @category constants
 */
export const rowIdPattern = /^row-[1-9][0-9]{0,6}(\.[1-9][0-9]{0,3})?$/

/**
 * The checked text shared by row ids and unbranded draft keys.
 *
 * **Details**
 *
 * A row id's text without the brand.
 *
 * @see {@link rowIdText.Encoded} for the row id text supplied as a string
 * @see {@link RowId} for the branded row identifier
 * @category models
 */
export const rowIdText = S.String.check(S.isPattern(rowIdPattern)).pipe(
  $I.annotate("RowIdText", { description: "The checked text shared by row ids and unbranded draft keys." })
)
export type rowIdText = typeof rowIdText.Type
export declare namespace rowIdText {
  /**
   * The unbranded row id on the wire.
   *
   * @see {@link rowIdText} for the schema that checks the row id text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * One item of a file: its row's number, and its part when the row holds several
 *
 * **Details**
 *
 * One item of a file, as the review, the saved decisions and the confirm name it: its row's number, and its part
 * when the row holds several items ("row-56", "row-8.2").
 *
 * @see {@link RowId.Encoded} for the row id supplied as a string
 * @category models
 */
export const RowId = rowIdText.annotate({ examples: ["row-7"] }).pipe(
  S.brand("RowId"),
  $I.annotate("RowId", {
    description: "One item of a file: its row's number, and its part when the row holds several"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    is: S.is(schema)
  }))
)
export type RowId = typeof RowId.Type
export declare namespace RowId {
  /**
   * The encoded value of `RowId`, written out.
   *
   * @see {@link RowId} for the schema that checks the row id supplied as a string
   * @category models
   */
  export type Encoded = string
}
