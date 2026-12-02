/**
 * A value the person typed, as text. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewDecision")

/**
 * The most characters a spreadsheet cell holds, and so the most a value the person writes may have.
 *
 * @category constants
 */
export const cellTextMax = 32767

/**
 * A value the person typed, as text: at most a spreadsheet cell's 32,767 characters.
 *
 * @category schemas
 */
export const CellText = S.String.check(S.isMaxLength(cellTextMax)).pipe(
  $I.annoteSchema("CellText", { description: "A value the person typed, as text" })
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
  export type Encoded = string
}
