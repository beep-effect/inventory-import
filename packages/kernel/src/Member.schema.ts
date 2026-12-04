/**
 * A person acting inside one organization: the actor every request runs as.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { emptyAsNone } from "@beep/schema/Wire"

import { MemberId, OrganizationId } from "./Ids.id.ts"
import { Role, hasRole } from "./Role.schema.ts"
import { aboutClass, aboutPath, aboutProperty } from "./Terms.rules.ts"
import { DisplayName } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One member as the key a page and its reads are kept under, and the text a page names its member in: the member's id
 * and their organization's, joined by `/` (`mem_dana/org_prairie`). Each part is an id's text (1 to 64 letters, digits,
 * `_` or `-`), so every member's key reads, and an empty text or anything else does not. Made from a member with
 * `Member.key`; compared with `sameMemberKey`.
 *
 * @category schemas
 */
export const MemberKey = S.String.check(
  S.isPattern(/^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_-]{1,64}$/, { expected: "a member's id and organization id" })
).pipe(
  S.brand("MemberKey"),
  $I.annotate("MemberKey", {
    description: "One member as a key: the member's id and their organization's, joined by a slash."
  })
)

/**
 * A `MemberKey` as code holds it: branded, so a text that was never a member's key cannot stand in for one.
 *
 * @category models
 */
export type MemberKey = typeof MemberKey.Type

/**
 * `MemberKey` as text: `id/organizationId`.
 *
 * @category models
 */
export declare namespace MemberKey {
  export type Encoded = string
}

/**
 * The page's member as text where a format has no absence but an empty text (a value kept beside a press, a line of
 * the tab's storage): `""` for nobody, the member's key otherwise. In code it is an `Option` of the key, so a reader
 * decides nobody with `O.match`, never by testing the text.
 *
 * @category schemas
 */
export const MemberKeyOrEmpty = MemberKey.pipe(
  emptyAsNone({ description: "The member's key; empty for nobody" }),
  $I.annotate("MemberKeyOrEmpty", { description: "The member's key, or an empty text for nobody." })
)

/**
 * `MemberKeyOrEmpty` in code: the member's key, or none for nobody.
 *
 * @category models
 */
export type MemberKeyOrEmpty = typeof MemberKeyOrEmpty.Type

/**
 * `MemberKeyOrEmpty` as text: `""` for nobody, `id/organizationId` for a member.
 *
 * @category models
 */
export declare namespace MemberKeyOrEmpty {
  export type Encoded = string
}

/**
 * True when two pages' members are the same: both nobody, or the same member of the same organization.
 *
 * @category predicates
 */
export const sameMemberKey: {
  /**
   * Data-last. Compare the supplied member key with other page keys.
   *
   * **Example** (Compare against a signed-out page)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { MemberKey, sameMemberKey } from "@inventory/kernel/Member"
   *
   * const matchesSignedOut = sameMemberKey(O.none())
   *
   * matchesSignedOut(O.none())
   * // => true
   * matchesSignedOut(O.some(MemberKey.make("mem_dana/org_prairie")))
   * // => false
   * ```
   */
  (that: O.Option<MemberKey>): (self: O.Option<MemberKey>) => boolean
  /**
   * Data-first. Compare both pages' keys at once.
   *
   * **Example** (Distinguish the same person in two organizations)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { MemberKey, sameMemberKey } from "@inventory/kernel/Member"
   *
   * const prairie = O.some(MemberKey.make("mem_dana/org_prairie"))
   * const valley = O.some(MemberKey.make("mem_dana/org_valley"))
   *
   * sameMemberKey(prairie, valley)
   * // => false
   * ```
   */
  (self: O.Option<MemberKey>, that: O.Option<MemberKey>): boolean
} = dual(2, S.toEquivalence(S.Option(MemberKey)))

/**
 * A person acting inside one organization: who they are, their role, and their tenant. Everything they read or write
 * is scoped to `organizationId`.
 *
 * It points at `inv:Member` (report 14 section 3.3): `id` is the subject's id, `organizationId` fills `membershipIn`,
 * `role` is lifted to one `Grant` at the organization's scope, `name` is the person's `name` and `organizationName` the
 * tenant's (report 18 section 7). The lift writes the tenant's name on the node `organizationId` names (decision 161)
 * and nothing for the person's, which no record identifies (decisions 133 and 155). A mark is an annotation and
 * changes nothing a value decodes to.
 *
 * **Example** (May this member write?)
 *
 * ```ts
 * import { Member } from "@inventory/kernel/Member"
 *
 * Member.allows({ role: "editor" }, "editor") // => true
 * ```
 *
 * @category schemas
 */
export class Member extends S.Opaque<Member, { readonly brand: unique symbol }>()(
  S.Struct({
    id: MemberId.pipe(
      S.annotateKey({ description: "Who this is: people are told apart by this id", ...aboutClass("inv:Member") })
    ),
    name: DisplayName.pipe(
      S.annotateKey({
        description: "The name people read. Not unique and can change, so it never decides a permission.",
        ...aboutPath([{ property: "inv:membershipOf", node: "inv:Person" }, { property: "inv:name" }])
      })
    ),
    role: Role.pipe(
      S.annotateKey({
        description: "What this member may do in this organization",
        ...aboutPath([
          {
            property: "inv:grantedTo",
            reverse: true,
            node: "inv:Grant",
            fixed: [{ property: "inv:grantScope", concept: "inv:GrantScopeKindScheme-organization" }]
          },
          { property: "inv:grantsRole" }
        ])
      })
    ),
    organizationId: OrganizationId.pipe(
      S.annotateKey({ description: "The organization the member acts in", ...aboutProperty("inv:membershipIn") })
    ),
    organizationName: DisplayName.pipe(
      S.annotateKey({
        description: "The organization's name, for the screen.",
        ...aboutPath([{ property: "inv:membershipIn", node: "inv:Tenant" }, { property: "inv:name" }])
      })
    )
  }).pipe(
    $I.annotate("Member", {
      description: "A person acting inside one organization: who they are, their role, and their tenant.",
      ...aboutClass("inv:Member")
    })
  )
) {
  /** True when the member's role is at least `minimum` (`hasRole` on their role). */
  static readonly allows: {
    /**
     * Data-first. Compare the member's role with the minimum.
     *
     * **Example** (Refuse access above the current role)
     *
     * ```ts
     * import { Member } from "@inventory/kernel/Member"
     *
     * Member.allows({ role: "viewer" }, "editor")
     * // => false
     * ```
     */
    (member: Pick<Member, "role">, minimum: Role): boolean
    /**
     * Data-last. Reuse the same minimum for several role checks.
     *
     * **Example** (Reuse the minimum required to edit)
     *
     * ```ts
     * import { Member } from "@inventory/kernel/Member"
     *
     * const canEdit = Member.allows("editor")
     *
     * canEdit({ role: "admin" })
     * // => true
     * canEdit({ role: "viewer" })
     * // => false
     * ```
     */
    (minimum: Role): (member: Pick<Member, "role">) => boolean
  } = dual(2, (member: Pick<Member, "role">, minimum: Role): boolean => hasRole(member.role, minimum))

  /** The member's key (`MemberKey`): their id and their organization's, as a page and its reads are kept under. */
  static readonly key = (member: Pick<Member, "id" | "organizationId">): MemberKey =>
    MemberKey.make(`${member.id}/${member.organizationId}`)

  /** The member's identity and role for request spans and logs. */
  static readonly annotations = (member: Member) => ({
    "actor.id": member.id,
    "actor.role": member.role,
    "organization.id": member.organizationId
  })
}

/**
 * `Member` on the wire.
 *
 * @category schemas
 */
export declare namespace Member {
  export interface Encoded {
    readonly id: MemberId.Encoded
    readonly name: DisplayName.Encoded
    readonly role: Role.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly organizationName: DisplayName.Encoded
  }
}
