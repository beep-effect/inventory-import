// Why no model answered: the five troubles the screens have words for. Plain values first, so the browser can take
// them without the schema.
import * as S from "effect/Schema"

export const aiTroubles = ["noKey", "refused", "busy", "badAnswer", "down"] as const

/** One of the five troubles: see `aiTroubles`. */
export type ModelTrouble = (typeof aiTroubles)[number]

/** Why no model answered, in the five cases the screens have words for (`modelSentences`). */
export const AiTrouble = S.Literals(aiTroubles).annotate({
  description:
    "noKey: no key, or AI turned off. refused: the key was refused or its account has no credit left (trying again " +
    "will not help). busy: rate-limited. badAnswer: an answer that did not fit. down: anything else."
})

/** One of the `AiTrouble` names. */
export type AiTrouble = typeof AiTrouble.Type
/** `AiTrouble` as it is written and sent. */
export declare namespace AiTrouble {
  export type Encoded = (typeof aiTroubles)[number]
}
