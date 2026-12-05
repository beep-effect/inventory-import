/**
 * The page's session ended or lost its organization: one of the two reasons a page is no longer its member's.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { NotSignedInCause } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"

import { $I } from "../../internal/identity.ts"

/**
 * The page's session ended or lost its organization.
 *
 * @category models
 */
export class StaleNoSession extends S.Opaque<StaleNoSession, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.tag(NotSignedInCause.Enum.NoSession),
    ended: S.Boolean.pipe(S.annotateKey({ description: "Whether reload keeps the session-ended marker" })),
    had: S.Option(Member).pipe(S.annotateKey({ description: "The member who owned the outgoing page, if any" }))
  }).pipe($I.annotate("StaleNoSession", { description: "The page's session ended or lost its organization." }))
) {}

export declare namespace StaleNoSession {
  /**
   * A stale page with no session, as encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly cause: "NoSession"
    readonly ended: boolean
    readonly had: O.Option<Member.Encoded>
  }
}
