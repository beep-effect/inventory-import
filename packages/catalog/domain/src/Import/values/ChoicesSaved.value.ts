/**
 * What saving an import's column choices did.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * What saving the column choices did: saved them, found them already so (nothing written), found the import closed,
 * or found it changing under every one of its `draftTries` tries (`busy`: nothing written).
 *
 * @category models
 */
export const ChoicesSaved = LiteralKit(["saved", "same", "closed", "busy"]).annotate({
  identifier: "ChoicesSaved",
  description: "What saving the column choices did: saved, already so, the import closed, or always changing"
})
export type ChoicesSaved = typeof ChoicesSaved.Type
export declare namespace ChoicesSaved {
  export type Encoded = "saved" | "same" | "closed" | "busy"
}
