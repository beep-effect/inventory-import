/**
 * Costs in tests, as a decoded cost holds them.
 *
 * @packageDocumentation
 */

import * as BigDecimal from "effect/BigDecimal"

import type { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"

/**
 * The cost the digits say, as a decoded cost holds it. TestSchema compares with `deepStrictEqual`, which also sees the
 * normal form a `BigDecimal` keeps once it is worked out, and the cost's own check works it out on every decoded cost.
 */
export const decodedCost = (digits: string): UnitCost => {
  const cost = BigDecimal.fromStringUnsafe(digits)
  BigDecimal.normalize(cost)
  return cost
}
