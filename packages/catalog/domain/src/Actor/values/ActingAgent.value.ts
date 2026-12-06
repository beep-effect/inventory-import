/**
 * Which of the server's own agents a call to the catalog's server Api is made by, as the site's Worker names it in a
 * header (`actingAgentHeader`). The server Api's session reads it and puts the agent's run, which the model declares,
 * on the person the session found, so the command's `decide` holds the agent to its cap and its event names it. The
 * one thing not to break: only the server Api reads it, so a page, which reaches the member Api alone, can never name
 * an agent for its own press; and it names an agent the model knows, never the run, so no caller sets a cap.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The header a server call names its agent in. Read on the catalog's server Api only.
 *
 * @category constants
 */
export const actingAgentHeader = "x-inventory-acting-agent"

/**
 * Which of the server's agents a call to the catalog's server Api is made by
 *
 * **Details**
 *
 * The agents the server runs for a person and may name on a call to the catalog's server Api: `Suggestions`, the run
 * that asks for suggestions (`suggester`).
 *
 * @category models
 */
export const ActingAgent = LiteralKit(["Suggestions"]).pipe(
  $I.annotate("ActingAgent", {
    description: "Which of the server's agents a call to the catalog's server Api is made by"
  }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type ActingAgent = typeof ActingAgent.Type
export declare namespace ActingAgent {
  /**
   * The `ActingAgent` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Suggestions"
}
