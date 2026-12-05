/**
 * The model provider the server can reach, which every answer a model gave names.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The model provider: OpenRouter (OPENROUTER_API_KEY).
 *
 * **Details**
 *
 * The model provider the server can reach. A union of one, so the wire keeps naming it.
 *
 * @category models
 */
export const AiProvider = LiteralKit(["OpenRouter"]).pipe(
  $I.annotate("AiProvider", {
    description: "The model provider: OpenRouter (OPENROUTER_API_KEY)."
  })
)
/** One of the `AiProvider` names. */
export type AiProvider = typeof AiProvider.Type
export declare namespace AiProvider {
  /**
   * The encoded value of `AiProvider`, written out.
   *
   * @category models
   */
  export type Encoded = "OpenRouter"
}
