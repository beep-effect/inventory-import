/**
 * The page's session ended or lost its organization: one of the two reasons a page is no longer its member's.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { NotSignedInCause } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"

import { $AccessWebId } from "../../internal/identity.ts"

const $I = $AccessWebId.create("Session")

/** The page's session ended or lost its organization. */
export class StaleNoSession extends S.Opaque<StaleNoSession, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.tag(NotSignedInCause.Enum["no session"]),
    ended: S.Boolean.pipe(S.annotateKey({ description: "Whether reload keeps the session-ended marker" })),
    had: S.Option(Member).pipe(S.annotateKey({ description: "The member who owned the outgoing page, if any" }))
  }).pipe($I.annoteSchema("StaleNoSession", { description: "The page's session ended or lost its organization." }))
) {}

/** A stale page with no session, as encoded. */
export declare namespace StaleNoSession {
  export interface Encoded {
    readonly cause: "no session"
    readonly ended: boolean
    readonly had: O.Option<Member.Encoded>
  }
}
