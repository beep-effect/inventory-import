/**
 * Why no model answered: the five troubles the screens have words for.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** Why no model answered, in the five cases the screens have words for (`modelSentences`). */
export const AiTrouble = LiteralKit(["noKey", "refused", "busy", "badAnswer", "down"]).annotate({
  description:
    "noKey: no key, or AI turned off. refused: the key was refused or its account has no credit left (trying again " +
    "will not help). busy: rate-limited. badAnswer: an answer that did not fit. down: anything else."
})

export const aiTroubles = AiTrouble.literals

/** One of the five troubles: see `aiTroubles`. */
export type ModelTrouble = AiTrouble

/** One of the `AiTrouble` names. */
export type AiTrouble = typeof AiTrouble.Type
/** The encoded value of `AiTrouble`, written out. */
export declare namespace AiTrouble {
  export type Encoded = "noKey" | "refused" | "busy" | "badAnswer" | "down"
}
