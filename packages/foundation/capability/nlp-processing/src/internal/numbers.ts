/**
 * The numeric schemas the package's models and tool boundaries share.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

/**
 * A numeric value greater than 0.
 *
 * **Example** (Check a positive number)
 *
 * ```ts
 * import { PositiveNumber } from "./numbers.ts"
 *
 * PositiveNumber.is(1.2)
 * // => true
 * PositiveNumber.is(0)
 * // => false
 * ```
 *
 * @category models
 */
export const PositiveNumber = S.Finite.check(
  S.isGreaterThan(0, { description: "A number greater than 0.", expected: "a number greater than 0" })
).pipe(
  $I.annotate("PositiveNumber", { description: "A numeric value greater than 0." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type PositiveNumber = typeof PositiveNumber.Type

export declare namespace PositiveNumber {
  /**
   * Encoded representation of {@link PositiveNumber}.
   *
   * @category models
   */
  export type Encoded = number
}
