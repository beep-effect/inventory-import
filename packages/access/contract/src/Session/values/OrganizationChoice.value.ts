/**
 * An organization the signed-in person belongs to, for the switch in the account menu.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { aboutClass, aboutProperty, noTerm } from "@inventory/kernel/TermsPointer"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * One of the person's organizations.
 *
 * **Details**
 *
 * An organization the signed-in person belongs to, for the switch in the account menu.
 *
 * It points at `inv:Tenant` (report 18 section 7): `id` is the subject's id and `name` the tenant's `name`.
 *
 * @see {@link OrganizationChoice.Encoded} for the organization as the account menu receives it
 * @category models
 */
export class OrganizationChoice extends S.Opaque<OrganizationChoice, { readonly brand: unique symbol }>()(
  S.Struct({
    // Marked with no description: a description here would change the OpenAPI document, which a mark must not.
    id: OrganizationId.pipe(S.annotateKey(aboutClass("inv:Tenant"))),
    memberId: MemberId.pipe(
      absentAsNone({ description: "The signed-in account's own membership, used to clear browser progress" }),
      S.annotateKey(noTerm("Screen"))
    ),
    name: DisplayName.pipe(
      S.annotateKey({
        description: "The organization's name, for the switch",
        examples: ["Example Works (test)"],
        ...aboutProperty("inv:name")
      })
    )
  }).pipe(
    $I.annotate("OrganizationChoice", {
      ...aboutClass("inv:Tenant"),
      description: "One of the person's organizations."
    })
  )
) {}

export declare namespace OrganizationChoice {
  /**
   * An organization the signed-in account can switch to.
   *
   * @see {@link OrganizationChoice} for the schema for an organization the account can switch to
   * @category models
   */
  export interface Encoded {
    readonly id: OrganizationId.Encoded
    readonly memberId?: MemberId.Encoded
    readonly name: DisplayName.Encoded
  }
}
