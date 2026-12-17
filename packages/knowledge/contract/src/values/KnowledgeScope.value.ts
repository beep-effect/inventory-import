/**
 * The scopes an agent's access token may carry for the knowledge routes. A scope never grants a ruling: no agent
 * credential accepts, rejects or withdraws.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * A scope an agent's token carries for the knowledge routes.
 *
 * **Details**
 *
 * `knowledge:propose` submits a proposal and `knowledge:read` reads. Each is granted on its own, beside `items:read`; a
 * token carries whichever its client asked for and its member approved.
 *
 * @see {@link KnowledgeScope.Encoded} for the two scope words.
 * @category models
 */
// literal-case: OAuth scope words, spelled as an access token and its clients carry them.
export const KnowledgeScope = LiteralKit(["knowledge:propose", "knowledge:read"]).pipe(
  $I.annotate("KnowledgeScope", { description: "A scope an agent's token carries for the knowledge routes." })
)
export type KnowledgeScope = typeof KnowledgeScope.Type
export declare namespace KnowledgeScope {
  /**
   * The encoded form of KnowledgeScope.
   *
   * @see {@link KnowledgeScope} for the scopes a token may carry.
   * @category models
   */
  export type Encoded = "knowledge:propose" | "knowledge:read"
}
