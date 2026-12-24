/**
 * The step a screen was on, as the saved progress stores it. Its identity is the one it had in
 * `SavedProgress.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The step the person was on, as in ?step=
 *
 * **Details**
 *
 * The step a screen was on, as in `?step=`.
 *
 * @see {@link ProgressStep.Encoded} for the progress step supplied as a string
 * @category models
 */
export const ProgressStep = S.String.check(S.isMinLength(1), S.isMaxLength(32), S.isPattern(/^[a-z-]+$/)).pipe(
  $I.annotate("ProgressStep", { description: "The step the person was on, as in ?step=", examples: ["review"] })
)
export type ProgressStep = typeof ProgressStep.Type
export declare namespace ProgressStep {
  /**
   * `ProgressStep` as it is stored.
   *
   * @see {@link ProgressStep} for the schema that checks the progress step supplied as a string
   * @category models
   */
  export type Encoded = string
}
