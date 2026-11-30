/**
 * An organization the signed-in person belongs to, for the switch in the account menu.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { OrganizationId } from "@inventory/kernel/Ids"
import { aboutClass, aboutProperty } from "@inventory/kernel/TermsPointer"
import { DisplayName } from "@inventory/kernel/Text"

import { $AccessContractId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in SessionState.read.ts: the annotation reads "Session/SessionState".
const $I = $AccessContractId.create("Session/SessionState")

/**
 * An organization the signed-in person belongs to, for the switch in the account menu.
 *
 * It points at `inv:Tenant` (report 18 section 7): `id` is the subject's id and `name` the tenant's `name`.
 *
 * @category schemas
 */
export class OrganizationChoice extends S.Opaque<OrganizationChoice, { readonly brand: unique symbol }>()(
  S.Struct({
    // Marked with no description: a description here would change the OpenAPI document, which a mark must not.
    id: OrganizationId.pipe(S.annotateKey(aboutClass("inv:Tenant"))),
    name: DisplayName.pipe(
      S.annotateKey({
        description: "The organization's name, for the switch",
        examples: ["Example Works (test)"],
        ...aboutProperty("inv:name")
      })
    )
  }).pipe(
    $I.annoteSchema("OrganizationChoice", {
      description: "One of the person's organizations.",
      ...aboutClass("inv:Tenant")
    })
  )
) {}

/** The encoded value of `OrganizationChoice`, written out. */
export declare namespace OrganizationChoice {
  export interface Encoded {
    readonly id: OrganizationId.Encoded
    readonly name: DisplayName.Encoded
  }
}
