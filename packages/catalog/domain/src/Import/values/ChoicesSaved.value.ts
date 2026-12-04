/**
 * What saving an import's column choices did.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What saving the column choices did: saved, already so, the import closed, or always changing
 *
 * **Details**
 *
 * What saving the column choices did: saved them, found them already so (nothing written), found the import closed,
 * or found it changing under every one of its `draftTries` tries (`Busy`: nothing written).
 *
 * @category models
 */
export const ChoicesSaved = LiteralKit(["Saved", "Same", "Closed", "Busy"]).pipe(
  $I.annotate("ChoicesSaved", {
    description: "What saving the column choices did: saved, already so, the import closed, or always changing"
  })
)
export type ChoicesSaved = typeof ChoicesSaved.Type
export declare namespace ChoicesSaved {
  /**
   * The `ChoicesSaved` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Saved" | "Same" | "Closed" | "Busy"
}
