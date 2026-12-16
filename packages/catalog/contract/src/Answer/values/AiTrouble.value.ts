/**
 * Why no model answered: the six troubles the screens have words for.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * noKey: no key is set. off: AI is turned off, with or without a key. Refused: the key was refused or its account has no credit left (trying again will not help). Busy: rate-limited. BadAnswer: an answer that did not fit. Down: anything else.
 *
 * **Details**
 *
 * Why no model answered, in the six cases the screens have words for (`modelSentences`).
 *
 * One of the `AiTrouble` names.
 *
 * @category models
 */
export const AiTrouble = LiteralKit(["NoKey", "Off", "Refused", "Busy", "BadAnswer", "Down"]).pipe(
  $I.annotate("AiTrouble", {
    description:
      "noKey: no key is set. off: AI is turned off, with or without a key. Refused: the key was refused or its account has no credit left (trying again will not help). Busy: rate-limited. BadAnswer: an answer that did not fit. Down: anything else."
  })
)

/**
 * The supported AI failure kinds in declaration order.
 *
 * @category constants
 */
export const aiTroubles = AiTrouble.literals

/**
 * One of the six troubles: see `aiTroubles`.
 *
 * @category models
 */
export type ModelTrouble = AiTrouble

export type AiTrouble = typeof AiTrouble.Type
export declare namespace AiTrouble {
  /**
   * The encoded value of `AiTrouble`, written out.
   *
   * @category models
   */
  export type Encoded = "NoKey" | "Off" | "Refused" | "Busy" | "BadAnswer" | "Down"
}
