/**
 * A claimed invitation, shared by the site and the access model. Its identifiers do not come from the browser.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import { MemberId, OrganizationId, RequestId, UserId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

const workspacePrefix = "org_demo_"

/**
 * An issued invitation claimed by one new account
 *
 * @see {@link DemoGrant.Encoded} for the invitation, issuer and account identifiers on a completed claim.
 * @category models
 */
export class DemoGrant extends S.Opaque<DemoGrant, { readonly brand: unique symbol }>()(
  S.Struct({
    invitationId: RequestId.pipe(S.annotateKey({ description: "The permanent idempotency key for this founding" })),
    issuerId: UserId.pipe(S.annotateKey({ description: "The operator who issued the invitation" })),
    userId: UserId.pipe(S.annotateKey({ description: "The new account that proved the invited address" }))
  }).pipe($I.annotate("DemoGrant", { description: "An issued invitation claimed by one new account" }))
) {
  static readonly equals = S.toEquivalence(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)

  /** The same invitation always founds the same organization with the same first administrator. */
  static readonly workspace = (grant: DemoGrant) => ({
    organizationId: OrganizationId.make(`${workspacePrefix}${grant.invitationId}`),
    memberId: MemberId.make(`mem_demo_${grant.invitationId}`),
    userId: grant.userId,
    name: "Supplier demo"
  })

  /** Whether an organization is one that {@link DemoGrant.workspace} founds, whoever acts in it. */
  static readonly isWorkspace = (organization: OrganizationId): boolean => Str.startsWith(workspacePrefix)(organization)
}

export declare namespace DemoGrant {
  /**
   * The three stable identifiers read from the claim.
   *
   * @see {@link DemoGrant} for the schema that checks all three identifiers before the workspace opens.
   * @category models
   */
  export interface Encoded {
    readonly invitationId: RequestId.Encoded
    readonly issuerId: UserId.Encoded
    readonly userId: UserId.Encoded
  }
}
