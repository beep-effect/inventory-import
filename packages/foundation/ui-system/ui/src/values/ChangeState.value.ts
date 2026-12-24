/**
 * How a change shown in place stands: proposed and waiting for the person, applied by a rule by itself, or accepted by
 * the person.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * How a change shown in place stands: proposed, applied by a rule, or accepted by the person.
 *
 * **Details**
 *
 * How a change shown in place stands.
 *
 * @see {@link ChangeState.Encoded} for the input alternatives including `"Proposed"` and `"Applied"`
 * @category models
 */
export const ChangeState = LiteralKit(["Proposed", "Applied", "Accepted"]).pipe(
  $I.annotate("ChangeState", {
    description: "How a change shown in place stands: proposed, applied by a rule, or accepted by the person."
  })
)

export type ChangeState = typeof ChangeState.Type

export declare namespace ChangeState {
  /**
   * A change's state, written as itself.
   *
   * @see {@link ChangeState} for the schema that distinguishes the cases including `"Proposed"` and `"Applied"`
   * @category models
   */
  export type Encoded = "Proposed" | "Applied" | "Accepted"
}
