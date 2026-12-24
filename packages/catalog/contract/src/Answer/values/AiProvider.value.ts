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
 * One of the `AiProvider` names.
 *
 * @see {@link AiProvider.Encoded} for the `"OpenRouter"` input for AiProvider
 * @category models
 */
export const AiProvider = LiteralKit(["OpenRouter"]).pipe(
  $I.annotate("AiProvider", {
    description: "The model provider: OpenRouter (OPENROUTER_API_KEY)."
  })
)
export type AiProvider = typeof AiProvider.Type
export declare namespace AiProvider {
  /**
   * The encoded value of `AiProvider`, written out.
   *
   * @see {@link AiProvider} for the schema that checks the `"OpenRouter"` input for AiProvider
   * @category models
   */
  export type Encoded = "OpenRouter"
}
