/**
 * The model provider the server can reach, which every answer a model gave names.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** The model provider the server can reach. A union of one, so the wire keeps naming it. */
export const AiProvider = S.Literals(["openrouter"]).annotate({
  description: "The model provider: OpenRouter (OPENROUTER_API_KEY)."
})
/** One of the `AiProvider` names. */
export type AiProvider = typeof AiProvider.Type
/** The encoded value of `AiProvider`, written out. */
export declare namespace AiProvider {
  export type Encoded = "openrouter"
}
