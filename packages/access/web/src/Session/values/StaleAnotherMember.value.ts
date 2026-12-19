/**
 * The AnotherMember case of {@link NotSignedInCause} means the browser session now belongs to a different member.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { NotSignedInCause } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"

import { $I } from "../../internal/identity.ts"

/**
 * The browser's session now belongs to another member.
 *
 * @see {@link StaleAnotherMember.Encoded} for the member change and the previous member, if known
 * @category models
 */
export class StaleAnotherMember extends S.Opaque<StaleAnotherMember, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.tag(NotSignedInCause.Enum.AnotherMember),
    ended: S.tag(false).pipe(
      S.annotateKey({ description: "Reload never keeps a session-ended marker for a different member" })
    ),
    had: S.Option(Member).pipe(S.annotateKey({ description: "The member who owned the outgoing page, if any" }))
  }).pipe($I.annotate("StaleAnotherMember", { description: "The browser's session now belongs to another member." }))
) {}

export declare namespace StaleAnotherMember {
  /**
   * A stale page with another member, as encoded.
   *
   * @see {@link StaleAnotherMember} for the schema that recognizes a page owned by another member
   * @category models
   */
  export interface Encoded {
    readonly cause: "AnotherMember"
    readonly ended: false
    readonly had: O.Option<Member.Encoded>
  }
}
