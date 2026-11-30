/**
 * How the item table stores stocking as a flag and a nullable date.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"

/** The columns that store a stocking value. */
export const stockingColumns = {
  isActive: S.BooleanFromBit,
  discontinuedOn: S.OptionFromNullOr(S.String)
}

/** The values both item writes give to the stocking columns. */
export const stockingToColumns = (stocking: Stocking) => ({
  isActive: isActive(stocking),
  discontinuedOn: discontinuedOn(stocking)
})
