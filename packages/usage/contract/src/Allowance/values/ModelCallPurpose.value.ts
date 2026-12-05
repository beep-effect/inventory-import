/**
 * What a model call is for. The usage model's `TakeCall` is sent with it, and the `ModelAllowance` gateway asks with it.
 *
 * **Details**
 *
 * The one thing not to break: each purpose points to a notation in `inv:ModelCallPurposeScheme` and is a word the `modelCall` table's check allows. One added here is added to neither: add it to the scheme, the table's
 * check as well.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { aboutScheme } from "@inventory/kernel/TermsPointer"

import { $I } from "../../internal/identity.ts"

// The identifier keeps the subject it had in ModelCall.payload.ts: the annotation reads "Allowance/ModelCall".
const purposeLiterals = ["View", "Check", "Suggest"] as const

/**
 * Each app purpose's stable concept notation in the inventory vocabulary.
 *
 * @category constants
 */
export const modelCallPurposeNotation = {
  View: "view",
  Check: "check",
  Suggest: "suggest"
} satisfies Record<(typeof purposeLiterals)[number], string>

/**
 * What a model call is for: the table assistant reading a request, the check that the key works, or suggestions for an import
 *
 * **Details**
 *
 * What a model call is for: the table assistant reading a request (`view`), the check that the key works (`check`),
 * or suggestions for an import's rows the rules cannot fix (`suggest`). Each maps to a concept in
 * `inv:ModelCallPurposeScheme` (report 18 section 5).
 *
 * @category models
 */
export const ModelCallPurpose = LiteralKit(purposeLiterals).pipe(
  $I.annotate("ModelCallPurpose", {
    description:
      "What a model call is for: the table assistant reading a request, the check that the key works, or suggestions for an import",
    ...aboutScheme("inv:ModelCallPurposeScheme"),
    conceptNotations: modelCallPurposeNotation
  })
)

export type ModelCallPurpose = typeof ModelCallPurpose.Type
export declare namespace ModelCallPurpose {
  /**
   * The supported call purposes as they are sent over the service boundary.
   *
   * @category models
   */
  export type Encoded = "View" | "Check" | "Suggest"
}
