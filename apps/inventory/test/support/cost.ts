/**
 * Costs in tests: written as digits, compared as digits.
 *
 * @packageDocumentation
 */

import * as BigDecimal from "effect/BigDecimal"

import type { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
/** The cost the digits say. */
export const cost = (digits: string): UnitCost => BigDecimal.fromStringUnsafe(digits)

/** A required cost as its digits: what an expectation compares. */
export const digits = (value: UnitCost): string => costDigits(value)
