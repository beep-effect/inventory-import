/**
 * Text that says something: a caller's reason or help with at least one character that is not a space. A blank one
 * is absent, so the Reason cell falls back to the status word or the kind's label and is never empty.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A caller's text with at least one character that is not a space
 *
 * **Details**
 *
 * Checks that the string holds a character matching `/\S/`, and exposes `is` as a guard for that check.
 *
 * @see {@link SaidText.Encoded} for the said text supplied as a string
 * @category models
 */
export const SaidText = S.String.check(S.isPattern(/\S/)).pipe(
  $I.annotate("SaidText", { description: "A caller's text with at least one character that is not a space" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type SaidText = typeof SaidText.Type

export declare namespace SaidText {
  /**
   * The encoded form accepted by the `SaidText` schema.
   *
   * @see {@link SaidText} for the schema that checks the said text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whether a caller's text says something; a blank one is read as absent.
 *
 * **Example** (Whether a caller's text says something; a blank one is read as absent)
 *
 * ```ts
 * import { isSaid } from "@inventory/review/Region/values/SaidText.value"
 *
 * isSaid("  ") // => false
 * isSaid("hello") // => true
 * isSaid("  hello  ") // => true
 * ```
 *
 * @category predicates
 */
export const isSaid = SaidText.is
