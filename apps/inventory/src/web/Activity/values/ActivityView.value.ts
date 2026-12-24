/**
 * The available Activity lists.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"

/**
 * The lists of the Activity page: import decisions, audit events, confirmed imports
 *
 * @see {@link ActivityView.Encoded} for the input alternatives including `"Decisions"` and `"Events"`
 * @category models
 */
export const ActivityView = LiteralKit(["Decisions", "Events", "Imports"]).pipe(
  $I.annotate("ActivityView", {
    description: "The lists of the Activity page: import decisions, audit events, confirmed imports"
  })
)
export type ActivityView = typeof ActivityView.Type

export declare namespace ActivityView {
  /**
   * The name used to identify an Activity list.
   *
   * @see {@link ActivityView} for the schema that distinguishes the cases including `"Decisions"` and `"Events"`
   * @category models
   */
  export type Encoded = "Decisions" | "Events" | "Imports"
}
