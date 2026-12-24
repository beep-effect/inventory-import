/**
 * The five things a confirm can have done with a row: the tags of a row's outcome.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Created an item, replaced a stored item as the person chose, found the SKU already there, not imported, or taken back: the item it created was removed, or the stored item it replaced was put back as it was
 *
 * **Details**
 *
 * The five things a confirm can have done with a row.
 *
 * @see {@link OutcomeKind.Encoded} for the input alternatives including `"Created"` and `"Updated"`
 * @category models
 */
export const OutcomeKind = LiteralKit(["Created", "Updated", "Already", "NotImported", "TakenBack"]).pipe(
  $I.annotate("OutcomeKind", {
    description:
      "Created an item, replaced a stored item as the person chose, found the SKU already there, not imported, or taken back: the item it created was removed, or the stored item it replaced was put back as it was"
  })
)
export type OutcomeKind = typeof OutcomeKind.Type
export declare namespace OutcomeKind {
  /**
   * The encoded value of `OutcomeKind`, written out.
   *
   * @see {@link OutcomeKind} for the schema that distinguishes the cases including `"Created"` and `"Updated"`
   * @category models
   */
  export type Encoded = "Created" | "Updated" | "Already" | "NotImported" | "TakenBack"
}
