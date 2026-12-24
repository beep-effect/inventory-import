/**
 * A member of one organization, as this browser keeps records for them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import { $I } from "../../internal/identity.ts"

/**
 * A member of one organization, whom records in this browser are kept for
 *
 * **Details**
 *
 * A member of one organization, as this browser keeps records for them: a draft's owner, a tab's notices.
 *
 * @see {@link MemberRef.Encoded} for the `organizationId` and `id` fields
 * @category models
 */
export class MemberRef extends S.Opaque<MemberRef, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.annotateKey({ description: "The organization the member acts in" }),
    id: MemberId.annotateKey({ description: "The member" })
  }).pipe(
    $I.annotate("MemberRef", { description: "A member of one organization, whom records in this browser are kept for" })
  )
) {
  /** The member signed in, as the records of this browser are kept for them. */
  static readonly of = (member: Member): MemberRef =>
    MemberRef.make({ organizationId: member.organizationId, id: member.id })

  static readonly equivalence = S.toEquivalence(this)
}
export declare namespace MemberRef {
  /**
   * The encoded form accepted by the `MemberRef` schema, with `organizationId`, `id`.
   *
   * @see {@link MemberRef} for the schema that checks the `organizationId` and `id` fields
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly id: MemberId.Encoded
  }
}
