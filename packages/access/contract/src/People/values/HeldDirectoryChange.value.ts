/**
 * An organization member's directory change awaiting an admin's decision.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { DisplayName, Instant } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

const kind = LiteralKit(["Deactivation", "Reactivation", "ViewerGrant"])

const fields = {
  organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization whose access would change" })),
  memberId: MemberId.pipe(S.annotateKey({ description: "The membership the directory change concerns" })),
  userId: UserId.pipe(S.annotateKey({ description: "The account bound to the directory person" })),
  name: DisplayName.pipe(S.annotateKey({ description: "The person's display name" })),
  arrivedAt: Instant.pipe(S.annotateKey({ description: "When the directory change was held" }))
}

/**
 * The identity of one reviewable directory revision
 *
 * @see {@link HeldDirectoryKey.Encoded} for the link and revision a caller sends to confirm or dismiss
 * @category models
 */
export class HeldDirectoryKey extends S.Opaque<HeldDirectoryKey, { readonly brand: unique symbol }>()(
  S.Struct({
    linkId: S.NonEmptyString.check(S.isMaxLength(255)).pipe(
      S.annotateKey({ description: "The operator-approved directory link" })
    ),
    revision: S.Int.check(S.isGreaterThan(0)).pipe(S.annotateKey({ description: "The revision the admin reviewed" }))
  }).pipe($I.annotate("HeldDirectoryKey", { description: "The identity of one reviewable directory revision" }))
) {}

export declare namespace HeldDirectoryKey {
  /** A directory change's scope-independent wire key.
   *
   * @see {@link HeldDirectoryKey} for the schema that reads it, refusing an empty link or a revision below one
   * @category models
   */
  export interface Encoded {
    readonly linkId: string
    readonly revision: number
  }
}

// The key keeps its own opaque type here: an annotation on it would read back as the plain struct.
const key = HeldDirectoryKey
// literal-case: Better Auth organization role name, spelled as Role spells it
const viewer = S.Literal("viewer")

class Deactivation extends S.Opaque<Deactivation, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Deactivation"), key, ...fields }).pipe(
    $I.annotate("Deactivation", { description: "The directory requests removal of the current membership" })
  )
) {}

class Reactivation extends S.Opaque<Reactivation, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Reactivation"),
    key,
    ...fields,
    role: S.OptionFromNullOr(viewer).pipe(S.annotateKey({ description: "The directory's current role grant, if any" })),
    newMemberId: MemberId.pipe(S.annotateKey({ description: "The fresh membership ID reserved for this reactivation" }))
  }).pipe(
    $I.annotate("Reactivation", { description: "The directory requests that this account return as a new member" })
  )
) {}

class ViewerGrant extends S.Opaque<ViewerGrant, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("ViewerGrant"),
    key,
    ...fields,
    role: viewer.pipe(S.annotateKey({ description: "The viewer role asserted by the directory" }))
  }).pipe($I.annotate("ViewerGrant", { description: "The directory requests the viewer role for a current member" }))
) {}

/**
 * A directory change held for an organization's admin
 *
 * @see {@link HeldDirectoryChange.Encoded} for the change as the People page receives it and storage keeps it
 * @category models
 */
export const HeldDirectoryChange = kind
  .mapMembers(() => Tuple.make(Deactivation, Reactivation, ViewerGrant))
  .pipe(
    S.toTaggedUnion("kind"),
    $I.annotate("HeldDirectoryChange", { description: "A directory change held for an organization's admin" })
  )

export type HeldDirectoryChange = typeof HeldDirectoryChange.Type

export declare namespace HeldDirectoryChange {
  /** The held directory change on the wire and in storage.
   *
   * @see {@link HeldDirectoryChange} for the schema that reads it, choosing the case by its kind
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "Deactivation"
        readonly key: HeldDirectoryKey.Encoded
        readonly organizationId: OrganizationId.Encoded
        readonly memberId: MemberId.Encoded
        readonly userId: UserId.Encoded
        readonly name: DisplayName.Encoded
        readonly arrivedAt: Instant.Encoded
      }
    | {
        readonly kind: "Reactivation"
        readonly key: HeldDirectoryKey.Encoded
        readonly organizationId: OrganizationId.Encoded
        readonly memberId: MemberId.Encoded
        readonly userId: UserId.Encoded
        readonly name: DisplayName.Encoded
        readonly arrivedAt: Instant.Encoded
        readonly role: "viewer" | null
        readonly newMemberId: MemberId.Encoded
      }
    | {
        readonly kind: "ViewerGrant"
        readonly key: HeldDirectoryKey.Encoded
        readonly organizationId: OrganizationId.Encoded
        readonly memberId: MemberId.Encoded
        readonly userId: UserId.Encoded
        readonly name: DisplayName.Encoded
        readonly arrivedAt: Instant.Encoded
        readonly role: "viewer"
      }
}
