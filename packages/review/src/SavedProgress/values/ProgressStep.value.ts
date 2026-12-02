/**
 * The step a screen was on, as the saved progress stores it. Its identity is the one it had in
 * `SavedProgress.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("SavedProgress")

/** The step a screen was on, as in `?step=`. */
export const ProgressStep = S.String.check(S.isMinLength(1), S.isMaxLength(32), S.isPattern(/^[a-z-]+$/)).pipe(
  $I.annoteSchema("ProgressStep", { description: "The step the person was on, as in ?step=", examples: ["review"] })
)
/** The decoded value of `ProgressStep`. */
export type ProgressStep = typeof ProgressStep.Type
/** `ProgressStep` as it is stored. */
export declare namespace ProgressStep {
  export type Encoded = string
}
