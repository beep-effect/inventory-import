/**
 * What a model call is for. The usage model's `TakeCall` is sent with it, and the `ModelAllowance` gateway asks with it.
 *
 * The one thing not to break: the three purposes are the notations of `inv:ModelCallPurposeScheme`'s concepts and the
 * words the `modelCall` table's check allows. One added here is added to neither: add it to the scheme, the table's
 * check as well.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { aboutScheme } from "@inventory/kernel/TermsPointer"

import { $UsageContractId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in ModelCall.payload.ts: the annotation reads "Allowance/ModelCall".
const $I = $UsageContractId.create("Allowance/ModelCall")

/**
 * What a model call is for: the table assistant reading a request (`view`), the check that the key works (`check`),
 * or suggestions for an import's rows the rules cannot fix (`suggest`). Each is the notation of a concept of
 * `inv:ModelCallPurposeScheme` (report 18 section 5).
 *
 * @category schemas
 */
export const ModelCallPurpose = LiteralKit(["view", "check", "suggest"]).pipe(
  $I.annoteSchema("ModelCallPurpose", {
    description:
      "What a model call is for: the table assistant reading a request, the check that the key works, or suggestions for an import",
    ...aboutScheme("inv:ModelCallPurposeScheme")
  })
)

/**
 * The decoded value of `ModelCallPurpose`.
 *
 * @category models
 */
export type ModelCallPurpose = typeof ModelCallPurpose.Type
/** The encoded value of `ModelCallPurpose`, written out. */
export declare namespace ModelCallPurpose {
  export type Encoded = "view" | "check" | "suggest"
}
