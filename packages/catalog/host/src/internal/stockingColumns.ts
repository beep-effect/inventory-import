/**
 * Stocking as a row of `itemRow` answers it: a flag and a nullable date.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"

import { $I } from "./identity.ts"

/**
 * The two selected values a stocking is read from.
 *
 * @category constants
 */
export const stockingColumns = {
  isActive: S.BooleanFromBit.pipe(
    $I.annotate("IsActive", { description: "Whether an item is active, as a stored bit." })
  ),
  discontinuedOn: S.OptionFromNullOr(IsoDate).pipe(
    $I.annotate("DiscontinuedOn", { description: "The stored date an item was discontinued, when available." })
  )
}
