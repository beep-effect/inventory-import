/**
 * A value the person typed, as text. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The most characters a spreadsheet cell holds, and so the most a value the person writes may have.
 *
 * @category constants
 */
export const cellTextMax = 32767

/**
 * A value the person typed, as text
 *
 * **Details**
 *
 * A value the person typed, as text: at most a spreadsheet cell's 32,767 characters.
 *
 * @category models
 */
export const CellText = S.String.check(S.isMaxLength(cellTextMax)).pipe(
  $I.annotate("CellText", { description: "A value the person typed, as text" })
)

/**
 * The decoded value of `CellText`.
 *
 * @category models
 */
export type CellText = typeof CellText.Type
/**
 * `CellText` as it is stored.
 *
 * @category models
 */
export declare namespace CellText {
  /**
   * The encoded form accepted by the `CellText` schema.
   *
   * @category models
   */
  export type Encoded = string
}
