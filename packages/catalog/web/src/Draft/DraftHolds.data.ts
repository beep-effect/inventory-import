/**
 * The draft's constants: no rows.
 *
 * @packageDocumentation
 */

import * as R from "effect/Record"

import type { Sides } from "./values/Side.value.ts"
import type { RowChanges } from "./values/State.value.ts"

/**
 * No row's decision with when and over what it was made.
 *
 * @category constants
 */
export const noSides: Sides = R.empty<string, Sides[string]>()

/**
 * No row's decision.
 *
 * @category constants
 */
export const noRows: RowChanges = R.empty<string, RowChanges[string]>()
