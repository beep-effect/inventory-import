/**
 * One member of an organization, as the People page shows them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { nullAsNone } from "@beep/schema/Wire"

import { MemberId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import { aboutClass, aboutPath, aboutProperty, noTerm } from "@inventory/kernel/TermsPointer"
import { DisplayName, Instant } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { AccountEmail } from "../../values/AccountEmail.value.ts"

/**
 * One member of the organization as the People page shows them
 *
 * **Details**
 *
 * The membership supplies `userId` for commands. Display data can be absent even when the account is linked.
 *
 * It is a view of the kernel's `Member` and points at `inv:Member`, never at `inv:Person` (report 14 section 3.6,
 * decision 99): `memberId` is the subject's id, `name` and `role` carry `Member.name`'s and `Member.role`'s paths,
 * `email` is the sign-in account's `accountEmail` (decision 134) and `joinedAt` the membership's `joinedAt` (decision
 * 100). The lift states nothing for the two paths that end in an attribute (decision 155).
 *
 * @see {@link Person.Encoded} for the roster wire format.
 * @category models
 */
export class Person extends S.Opaque<Person, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.pipe(
      S.annotateKey({
        description: "The member's id: what the address of a change of role or a removal names",
        examples: [MemberId.make("mem_marcus")],
        ...aboutClass("inv:Member")
      })
    ),
    userId: S.OptionFromNullOr(UserId).pipe(
      S.annotateKey({
        description: "The linked sign-in account used to target membership commands",
        ...noTerm("Screen")
      }),
      S.withDecodingDefaultKey(Effect.succeed(null))
    ),
    name: DisplayName.pipe(
      S.annotateKey({
        description: "The name people read. Not unique, so it never tells two people apart",
        ...aboutPath([{ property: "inv:membershipOf", node: "inv:Person" }, { property: "inv:name" }])
      })
    ),
    email: AccountEmail.pipe(
      nullAsNone({
        description: "The email of the person's account; null for a member with no account",
        ...aboutPath([{ property: "inv:memberAccount", node: "inv:SignInAccount" }, { property: "inv:accountEmail" }])
      })
    ),
    // Marked with no description: a description here would change the OpenAPI document, which a mark must not.
    role: Role.pipe(
      S.annotateKey(
        aboutPath([
          {
            property: "inv:grantedTo",
            reverse: true,
            node: "inv:Grant",
            fixed: [{ property: "inv:grantScope", concept: "inv:GrantScopeKindScheme-organization" }]
          },
          { property: "inv:grantsRole" }
        ])
      )
    ),
    joinedAt: Instant.pipe(
      nullAsNone({
        description: "When they became a member; null when that is not known",
        ...aboutProperty("inv:joinedAt")
      })
    )
  }).pipe(
    $I.annotate("Person", {
      ...aboutClass("inv:Member"),
      description: "One member of the organization as the People page shows them"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  static readonly JsonValue = this.pipe(
    S.toCodecJson,
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
  static readonly Collection = this.pipe(
    S.Array,
    withStatics((items) => ({
      JsonValue: items.pipe(
        S.toCodecJson,
        withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) }))
      )
    }))
  )
}

export declare namespace Person {
  /**
   * A person's membership details. An unknown email or joining time is represented by null.
   *
   * @see {@link Person} for the decoded roster entry.
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly userId?: UserId.Encoded | null
    readonly name: DisplayName.Encoded
    readonly email: AccountEmail.Encoded | null
    readonly role: Role.Encoded
    readonly joinedAt: Instant.Encoded | null
  }
}
