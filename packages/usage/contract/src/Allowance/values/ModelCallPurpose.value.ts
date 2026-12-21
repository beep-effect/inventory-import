/**
 * The {@link ModelAllowanceGateway} sends the purpose of a call to the usage model.
 *
 * **Details**
 *
 * The {@link modelCallPurposeNotation} mapping points into `inv:ModelCallPurposeScheme`.
 * Add new purposes to the scheme as well as the mapping.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { aboutScheme } from "@inventory/kernel/TermsPointer"

import { $I } from "../../internal/identity.ts"

// The identifier keeps the subject it had in ModelCall.payload.ts: the annotation reads "Allowance/ModelCall".
const purposeLiterals = ["View", "Suggest", "Score"] as const

/**
 * Each app purpose's stable concept notation in the inventory vocabulary.
 *
 * @see {@link ModelCallPurpose} for the purposes that need a notation
 * @category constants
 */
export const modelCallPurposeNotation = {
  View: "view",
  Suggest: "suggest",
  Score: "score"
} satisfies Record<(typeof purposeLiterals)[number], string>

/**
 * What a model call is for: the table assistant reading a request, suggestions for an import, or a suggestion's score
 *
 * **Details**
 *
 * What a model call is for: the table assistant reading a request (`view`), or suggestions for an import's rows the
 * rules cannot fix (`suggest`), or a score of how likely one of those suggestions is right (`score`). Each maps to a concept in `inv:ModelCallPurposeScheme` (report 18 section 5). The
 * scheme's `check` is no purpose a call is sent with: only a stored `CallTaken` names it.
 *
 * @see {@link ModelCallPurpose.Encoded} for the purpose values sent to the service
 * @see {@link modelCallPurposeNotation} for the vocabulary term for each purpose
 * @category models
 */
export const ModelCallPurpose = LiteralKit(purposeLiterals).pipe(
  $I.annotate("ModelCallPurpose", {
    description:
      "What a model call is for: the table assistant reading a request, suggestions for an import, or a suggestion's score",
    ...aboutScheme("inv:ModelCallPurposeScheme"),
    conceptNotations: modelCallPurposeNotation
  })
)

export type ModelCallPurpose = typeof ModelCallPurpose.Type
export declare namespace ModelCallPurpose {
  /**
   * The supported call purposes as they are sent over the service boundary.
   *
   * @see {@link ModelCallPurpose} for the schema that accepts the three supported purposes
   * @category models
   */
  export type Encoded = "View" | "Suggest" | "Score"
}
