/**
 * `Step`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The id of one press on the review that changed something
 *
 * **Details**
 *
 * The id of one press that changed something: made once, when the person presses, and carried by the act the press
 * hands on. It is the region's own (this package knows nothing of whoever keeps the decisions); a caller that sends
 * the act on names its own step with the same text.
 *
 * @see {@link Step.Encoded} for the step supplied as a string
 * @category models
 */
export const Step = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("Step", {
    description: "The id of one press on the review that changed something",
    examples: ["0f8fad5b-d9cb-469f-a165-70867728950e"]
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type Step = typeof Step.Type
export declare namespace Step {
  /**
   * `Step` as it is encoded.
   *
   * @see {@link Step} for the schema that checks the step supplied as a string
   * @category models
   */
  export type Encoded = string
}
