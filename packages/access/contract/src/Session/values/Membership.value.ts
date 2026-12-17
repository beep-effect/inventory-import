/**
 * An organization a test account belongs to, and its role there, as the sign-in page shows it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Role } from "@inventory/kernel/Role"
import { noTerm } from "@inventory/kernel/TermsPointer"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * An organization the account belongs to, earliest first, and its role there.
 *
 * **Details**
 *
 * An organization a test account belongs to, and its role there.
 *
 * It stands for no term (decision 21): it holds no member id, so it names no membership, only what the sign-in page
 * shows of one. The {@link noTerm} annotation records this, and none of its fields carries a mark (gate 5's P15).
 *
 * @see {@link Membership.Encoded} for the organization and role shown for a test account
 * @category models
 */
export class Membership extends S.Opaque<Membership, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationName: DisplayName.pipe(S.annotateKey({ description: "The organization's name" })),
    role: Role.pipe(S.annotateKey({ description: "The account's role in this organization" }))
  }).pipe(
    $I.annotate("Membership", {
      ...noTerm("Screen"),
      description: "An organization the account belongs to, earliest first, and its role there."
    })
  )
) {}

export declare namespace Membership {
  /**
   * The organization name and role shown for a test account.
   *
   * @see {@link Membership} for the schema that reads an account's organization and role
   * @category models
   */
  export interface Encoded {
    readonly organizationName: DisplayName.Encoded
    readonly role: Role.Encoded
  }
}
