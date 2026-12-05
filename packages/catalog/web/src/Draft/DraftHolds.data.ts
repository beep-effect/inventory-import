/**
 * The draft's constants: no rows, and the bound on what a row may be written over.
 *
 * @packageDocumentation
 */

import type { Sides } from "./values/Side.value.ts"
import type { RowChanges } from "./values/State.value.ts"

/**
 * No row's decision with when and over what it was made.
 *
 * @category constants
 */
export const noSides: Sides = {}

/**
 * No row's decision.
 *
 * @category constants
 */
export const noRows: RowChanges = {}

/**
 * The most decisions a row may name as what it may be written over, as the contract bounds it.
 *
 * @category constants
 */
export const overBound = 50
