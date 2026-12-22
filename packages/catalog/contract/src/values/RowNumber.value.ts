/**
 * A row of the file as Excel numbers it: from 1, and no higher than a row id can carry.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * The highest row number a row id can carry (`row-9999999`): a staged row numbered past it could not be named by
 * the review, so it is refused as the request it is instead of failing the review later.
 *
 * @category constants
 */
export const maxRowNumber = 9_999_999

/**
 * A row of the file as Excel numbers it: from 1
 *
 * **Details**
 *
 * A row of the file as Excel numbers it: from 1, and no higher than a row id can carry. Row 0 does not exist in a
 * spreadsheet, and a row id of it would be refused (`RowId`), so it is refused here.
 *
 * A row of the file as Excel numbers it.
 *
 * @see {@link RowNumber.Encoded} for the row number supplied as a number
 * @category models
 */
export const RowNumber = S.Int.check(S.isBetween({ minimum: 1, maximum: maxRowNumber })).pipe(
  $I.annotate("RowNumber", {
    description: "A row of the file as Excel numbers it: from 1",
    examples: [7]
  })
)
export type RowNumber = typeof RowNumber.Type
export declare namespace RowNumber {
  /**
   * The encoded value of `RowNumber`, written out.
   *
   * @see {@link RowNumber} for the schema that checks the row number supplied as a number
   * @category models
   */
  export type Encoded = number
}
