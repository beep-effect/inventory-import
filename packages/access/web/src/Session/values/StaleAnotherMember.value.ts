/**
 * The browser's session now belongs to another member: one of the two reasons a page is no longer its member's.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { NotSignedInCause } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"

import { $AccessWebId } from "../../internal/identity.ts"

const $I = $AccessWebId.create("Session")

/** The browser's session now belongs to another member. */
export class StaleAnotherMember extends S.Opaque<StaleAnotherMember, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.tag(NotSignedInCause.Enum["another member"]),
    ended: S.tag(false).pipe(
      S.annotateKey({ description: "Reload never keeps a session-ended marker for a different member" })
    ),
    had: S.Option(Member).pipe(S.annotateKey({ description: "The member who owned the outgoing page, if any" }))
  }).pipe(
    $I.annoteSchema("StaleAnotherMember", { description: "The browser's session now belongs to another member." })
  )
) {}

/** A stale page with another member, as encoded. */
export declare namespace StaleAnotherMember {
  export interface Encoded {
    readonly cause: "another member"
    readonly ended: false
    readonly had: O.Option<Member.Encoded>
  }
}
