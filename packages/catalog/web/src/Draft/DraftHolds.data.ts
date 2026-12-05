/**
 * The draft's constants: no rows.
 *
 * @packageDocumentation
 */

import type { Sides } from "./values/Side.value.ts"
import type { RowChanges } from "./values/State.value.ts"

/** No row's decision with when and over what it was made. */
export const noSides: Sides = {}

/** No row's decision. */
export const noRows: RowChanges = {}
