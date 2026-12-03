/**
 * A step is only the label of an act the person can undo: the rows of one group act share it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/** The id the screen gives one act at the press: never empty. The rows of a group act share it. */
export const Step = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe($I.annotate("Step", {
  description: "The id the screen gives one act at the press; the rows of a group act share it"
}))
/** The decoded value of `Step`. */
export type Step = typeof Step.Type
/** `Step` on the wire. */
export declare namespace Step {
  export type Encoded = string
}
