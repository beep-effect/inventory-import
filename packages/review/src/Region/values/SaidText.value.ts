/**
 * Text that says something: a caller's reason or help with at least one character that is not a space. A blank one
 * is absent, so the Reason cell falls back to the status word or the kind's label and is never empty (Benjamin,
 * 2026-12-01).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/**
 * A caller's text with at least one character that is not a space.
 *
 * @category schemas
 */
export const SaidText = S.String.check(S.isPattern(/\S/)).pipe(
  $I.annoteSchema("SaidText", { description: "A caller's text with at least one character that is not a space" })
)

/**
 * The decoded value of `SaidText`.
 *
 * @category models
 */
export type SaidText = typeof SaidText.Type

/**
 * `SaidText` as it is encoded.
 *
 * @category models
 */
export declare namespace SaidText {
  export type Encoded = string
}

/**
 * Whether a caller's text says something; a blank one is read as absent.
 *
 * @example isSaid("  ") // false
 */
export const isSaid = S.is(SaidText)
