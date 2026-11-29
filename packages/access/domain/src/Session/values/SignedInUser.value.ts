/**
 * What a valid session says: whose it is, and the organization they last chose.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"

import { $AccessDomainId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in MemberDirectory.port.ts: the annotation reads "Session/MemberDirectory".
const $I = $AccessDomainId.create("Session/MemberDirectory")

/**
 * What a valid session says: whose it is, and the organization they last chose.
 *
 * @category schemas
 */
export class SignedInUser extends S.Opaque<SignedInUser, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId.pipe(S.annotateKey({ description: "Who signed in" })),
    email: AccountEmail.pipe(S.annotateKey({ description: "The email they signed in with" })),
    active: S.Option(OrganizationId).pipe(
      S.annotateKey({ description: "The organization they last chose. None until they choose one" })
    )
  }).pipe($I.annoteSchema("SignedInUser", { description: "What a valid session says: whose it is, and where" }))
) {}
/** The encoded value of `SignedInUser`, written out. */
export declare namespace SignedInUser {
  export interface Encoded {
    readonly userId: UserId.Encoded
    readonly email: AccountEmail.Encoded
    readonly active: O.Option<OrganizationId.Encoded>
  }
}
