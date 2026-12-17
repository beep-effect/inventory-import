/**
 * Why a knowledge route refused its caller before the model was asked: no credential, the wrong scope, a grant no
 * longer standing, an assertion that does not verify, a probe that could not be observed or a body that could not be
 * read. The model's own rejections come back beside these, as the model declares them.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Which check refused a knowledge call.
 *
 * **Details**
 *
 * - `NoCredential`: neither a bearer token nor a signed-in session.
 * - `UnreadableGrant`: the token does not verify, or names no organization.
 * - `ScopeMissing`: the token lacks the route's scope; every token is refused a ruling.
 * - `ConsentRevoked`, `MemberRemoved`: the token's consent or its member is gone.
 * - `NotThePerson`: a ruling from a session an operator opened as somebody else.
 * - `AssertionRefused`: the passkey assertion does not verify over the ruling digest with one of the person's own
 *   passkeys.
 * - `ProbeUnread`: a named check could not be observed.
 * - `UnreadableBody`: the body does not decode.
 *
 * @see {@link KnowledgeRefusalReason.Encoded} for the reason words.
 * @category models
 */
export const KnowledgeRefusalReason = LiteralKit([
  "NoCredential",
  "UnreadableGrant",
  "ScopeMissing",
  "ConsentRevoked",
  "MemberRemoved",
  "NotThePerson",
  "AssertionRefused",
  "ProbeUnread",
  "UnreadableBody"
]).pipe($I.annotate("KnowledgeRefusalReason", { description: "Which check refused a knowledge call." }))
export type KnowledgeRefusalReason = typeof KnowledgeRefusalReason.Type
export declare namespace KnowledgeRefusalReason {
  /**
   * The encoded form of KnowledgeRefusalReason.
   *
   * @see {@link KnowledgeRefusalReason} for what each reason means.
   * @category models
   */
  export type Encoded =
    | "NoCredential"
    | "UnreadableGrant"
    | "ScopeMissing"
    | "ConsentRevoked"
    | "MemberRemoved"
    | "NotThePerson"
    | "AssertionRefused"
    | "ProbeUnread"
    | "UnreadableBody"
}

/**
 * The HTTP status a refusal is answered with.
 *
 * **Details**
 *
 * A missing or unreadable credential is 401, a credential that may not do this is 403, a check that could not be
 * observed is 422 and a body that does not decode is 400.
 *
 * **Example** (A token without the scope is forbidden)
 *
 * ```ts
 * import { refusalStatus } from "@inventory/knowledge-contract/Knowledge.rejection"
 *
 * refusalStatus("ScopeMissing") // => 403
 * ```
 *
 * @category getters
 */
export const refusalStatus = (reason: KnowledgeRefusalReason): number =>
  KnowledgeRefusalReason.match(reason, {
    NoCredential: () => 401,
    UnreadableGrant: () => 401,
    ScopeMissing: () => 403,
    ConsentRevoked: () => 403,
    MemberRemoved: () => 403,
    NotThePerson: () => 403,
    AssertionRefused: () => 403,
    ProbeUnread: () => 422,
    UnreadableBody: () => 400
  })

/**
 * A knowledge route refused its caller before the model was asked.
 *
 * @see {@link KnowledgeRefused.Encoded} for the form it is read from.
 * @category errors
 */
export class KnowledgeRefused extends S.TaggedError<KnowledgeRefused, { readonly brand: unique symbol }>(
  $I.id("KnowledgeRefused")
)(
  "KnowledgeRefused",
  { reason: KnowledgeRefusalReason.annotateKey({ description: "Which check refused the call." }) },
  { description: "A knowledge route refused its caller before the model was asked." }
) {
  /** A refusal: one Info line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }

  static readonly is = S.is(this)
}
export declare namespace KnowledgeRefused {
  /**
   * `KnowledgeRefused` on the wire.
   *
   * @see {@link KnowledgeRefused} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "KnowledgeRefused"
    readonly reason: KnowledgeRefusalReason.Encoded
  }
}
