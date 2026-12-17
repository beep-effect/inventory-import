/**
 * The scopes a registered MCP client or a device code may be granted: `items:read` reads the organization's items,
 * `knowledge:propose` submits a proposal and `knowledge:read` reads the knowledge model. No scope rules on a
 * proposal: a ruling takes a person's passkey, never a token.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A scope this site grants an access token.
 *
 * **Details**
 *
 * Each route asks for one: the items MCP route for `items:read`, the knowledge `Propose` route for
 * `knowledge:propose` and its reads for `knowledge:read`. A token is granted the ones its client asked for and its
 * member approved, so a token for one reads nothing of another.
 *
 * @see {@link McpScope.Encoded} for the three scope words.
 * @category models
 */
// literal-case: OAuth scope words, spelled as an access token and its clients carry them.
export const McpScope = LiteralKit(["items:read", "knowledge:propose", "knowledge:read"]).pipe(
  $I.annotate("McpScope", { description: "A scope this site grants an access token." })
)
export type McpScope = typeof McpScope.Type
export declare namespace McpScope {
  /**
   * The encoded form of McpScope.
   *
   * @see {@link McpScope} for the route each scope opens.
   * @category models
   */
  export type Encoded = "items:read" | "knowledge:propose" | "knowledge:read"
}

/**
 * A space-separated scope request of scopes this site grants.
 *
 * **Details**
 *
 * OAuth writes a requested scope space-separated; it is read as one or more scopes this site grants. A word this site
 * does not grant, an empty request or a doubled space does not decode, so a code asking for one is refused whole rather
 * than granted in part.
 *
 * @see {@link ScopeText.Encoded} for the text on the wire.
 * @category models
 */
export const ScopeText = S.String.pipe(
  S.decodeTo(
    S.NonEmptyArray(S.String),
    SchemaTransformation.transform<A.NonEmptyReadonlyArray<string>, string>({
      decode: Str.split(" "),
      encode: A.join(" ")
    })
  ),
  S.decodeTo(S.NonEmptyArray(McpScope)),
  $I.annotate("ScopeText", { description: "A space-separated scope request of scopes this site grants." })
)
export type ScopeText = typeof ScopeText.Type
export declare namespace ScopeText {
  /**
   * The encoded form of ScopeText.
   *
   * @see {@link ScopeText} for the scopes it decodes to.
   * @category models
   */
  export type Encoded = string
}
