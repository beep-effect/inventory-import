/**
 * The draft's constants: no rows, and the bound on what a row may be written over.
 *
 * @packageDocumentation
 */

import type * as DraftState from "./Draft.state.ts"
import type { Sides } from "./values/Side.value.ts"

/** No row's decision with when and over what it was made. */
export const noSides: Sides = {}

/** No row's decision. */
export const noRows: DraftState.RowChanges = {}

/** The most decisions a row may name as what it may be written over, as the contract bounds it. */
export const overBound = 50
