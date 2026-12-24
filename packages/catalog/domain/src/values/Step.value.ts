/**
 * A step is only the label of an act the person can undo: the rows of one group act share it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * The id the screen gives one act at the press; the rows of a group act share it
 *
 * **Details**
 *
 * The id the screen gives one act at the press: never empty. The rows of a group act share it.
 *
 * @see {@link Step.Encoded} for the step supplied as a string
 * @category models
 */
export const Step = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("Step", {
    description: "The id the screen gives one act at the press; the rows of a group act share it"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type Step = typeof Step.Type
export declare namespace Step {
  /**
   * The `Step` shape as it is encoded.
   *
   * @see {@link Step} for the schema that checks the step supplied as a string
   * @category models
   */
  export type Encoded = string
}
