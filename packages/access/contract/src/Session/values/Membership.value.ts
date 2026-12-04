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
 * shows of one. Its own annotations say so, and none of its fields carries a mark (gate 5's P15).
 *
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
   * The organization, membership and role carried to the organization picker.
   *
   * @category models
   */
  export interface Encoded {
    readonly organizationName: DisplayName.Encoded
    readonly role: Role.Encoded
  }
}
