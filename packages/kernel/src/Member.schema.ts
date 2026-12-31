/**
 * A person acting inside one organization: the actor every request runs as.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { emptyAsNone } from "@beep/schema/Wire"

import { MemberId, OrganizationId } from "./Ids.id.ts"
import { Role, hasRole } from "./Role.schema.ts"
import { aboutClass, aboutPath, aboutProperty } from "./Terms.rules.ts"
import { DisplayName } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One member as a key: the member's id and their organization's, joined by a slash.
 *
 * **Details**
 *
 * The decoded key is branded, so unvalidated text cannot be used as a member key.
 *
 * Each component is an id of 1 to 64 letters, digits, underscores or hyphens. Use `Member.key` to make the key from a member and `sameMemberKey` to compare optional keys.
 *
 * @see {@link MemberKey.Encoded} for the member key supplied as a string
 * @see {@link sameMemberKey} for how to compare two keys
 * @see {@link Member} for the record identified by this key
 * @category models
 */
export const MemberKey = S.String.check(
  S.isPattern(/^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_-]{1,64}$/, { expected: "a member's id and organization id" })
).pipe(
  S.brand("MemberKey"),
  $I.annotate("MemberKey", {
    description: "One member as a key: the member's id and their organization's, joined by a slash."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema)
  }))
)

export type MemberKey = typeof MemberKey.Type

export declare namespace MemberKey {
  /**
   * The plain-text key, formed as the member id followed by the organization id with a slash between them.
   *
   * @see {@link MemberKey} for the schema that checks the member key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The member's key, or an empty text for nobody.
 *
 * **Details**
 *
 * Use this shape in storage that represents absence with empty text. The decoder reads an `Option` so callers can handle absence with `O.match`.
 *
 * @see {@link MemberKeyOrEmpty.Encoded} for the member key or empty supplied as a string
 * @see {@link MemberKey} for the rules for a nonempty key
 * @category models
 */
export const MemberKeyOrEmpty = MemberKey.pipe(
  emptyAsNone({ description: "The member's key; empty for nobody" }),
  $I.annotate("MemberKeyOrEmpty", { description: "The member's key, or an empty text for nobody." })
)

export type MemberKeyOrEmpty = typeof MemberKeyOrEmpty.Type

export declare namespace MemberKeyOrEmpty {
  /**
   * The member key as plain text. An empty string means nobody is signed in.
   *
   * @see {@link MemberKeyOrEmpty} for the schema that checks the member key or empty supplied as a string
   * @category models
   */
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
 * A person acting inside one organization: who they are, their role, and their tenant.
 *
 * **Details**
 *
 * All reads and writes use the member's `organizationId`. The ontology mark identifies the membership and puts the name on the membership's person and the organization name on its tenant. The role maps to a grant scoped to the organization. These marks do not change decoding.
 *
 * **Example** (May this member write?)
 *
 * ```ts
 * import { Member } from "@inventory/kernel/Member"
 *
 * Member.allows({ role: "editor" }, "editor") // => true
 * ```
 *
 * @see {@link Member.Encoded} for fields such as `id` and `name`
 * @category models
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

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  static readonly Collection = this.pipe(
    S.Array,
    withStatics((schema) => ({
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace Member {
  /**
   * The person, role and organization information carried across the session boundary.
   *
   * @see {@link Member} for the schema that checks fields such as `id` and `name`
   * @category models
   */
  export interface Encoded {
    readonly id: MemberId.Encoded
    readonly name: DisplayName.Encoded
    readonly role: Role.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly organizationName: DisplayName.Encoded
  }
}
