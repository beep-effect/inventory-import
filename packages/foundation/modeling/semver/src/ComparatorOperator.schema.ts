/**
 * The relational operators a SemVer comparator applies to its version.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * The five relational operators supported by SemVer comparators.
 *
 * **Example** (Validate comparator operator literals)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ComparatorOperator } from "@beep/semver/ComparatorOperator"
 *
 * S.is(ComparatorOperator)(">=") // => true
 * S.is(ComparatorOperator)("~") // => false
 * ```
 *
 * @see {@link ComparatorOperator.Encoded} for the equality and ordering symbols
 * @category models
 */
// literal-case: the relational operators as SemVer ranges write them
export const ComparatorOperator = LiteralKit(["=", ">", ">=", "<", "<="]).pipe(
  $I.annotate("ComparatorOperator", {
    description: "The five relational operators supported by SemVer comparators."
  })
)
export type ComparatorOperator = typeof ComparatorOperator.Type
export declare namespace ComparatorOperator {
  /**
   * `ComparatorOperator` as it is encoded.
   *
   * @see {@link ComparatorOperator} for the schema that checks the equality and ordering symbols
   * @category models
   */
  export type Encoded = "=" | ">" | ">=" | "<" | "<="
}
