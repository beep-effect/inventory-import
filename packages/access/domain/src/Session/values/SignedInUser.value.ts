/**
 * What a valid session says: whose it is, and the organization they last chose.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * What a valid session says: whose it is, and where
 *
 * **Details**
 *
 * What a valid session says: whose it is, and the organization they last chose.
 *
 * @see {@link SignedInUser.Encoded} for the account and organization fields a session supplies
 * @category models
 */
export class SignedInUser extends S.Opaque<SignedInUser, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId.pipe(S.annotateKey({ description: "Who signed in" })),
    email: AccountEmail.pipe(S.annotateKey({ description: "The email they signed in with" })),
    active: S.Option(OrganizationId).pipe(
      S.annotateKey({ description: "The organization they last chose. None until they choose one" })
    )
  }).pipe($I.annotate("SignedInUser", { description: "What a valid session says: whose it is, and where" }))
) {}
export declare namespace SignedInUser {
  /**
   * The account identifier, email and active organization resolved from the session.
   *
   * @see {@link SignedInUser} for the schema that checks the identity resolved from a session
   * @category models
   */
  export interface Encoded {
    readonly userId: UserId.Encoded
    readonly email: AccountEmail.Encoded
    readonly active: O.Option<OrganizationId.Encoded>
  }
}
