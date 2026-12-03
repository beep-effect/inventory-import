/**
 * `Step`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/**
 * The id of one press that changed something: made once, when the person presses, and carried by the act the press
 * hands on. It is the region's own (this package knows nothing of whoever keeps the decisions); a caller that sends
 * the act on names its own step with the same text.
 */
export const Step = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annoteSchema("Step", {
    description: "The id of one press on the review that changed something",
    examples: ["0f8fad5b-d9cb-469f-a165-70867728950e"]
  })
)

/** The decoded value of `Step`. */
export type Step = typeof Step.Type
/** `Step` as it is encoded. */
export declare namespace Step {
  export type Encoded = string
}
