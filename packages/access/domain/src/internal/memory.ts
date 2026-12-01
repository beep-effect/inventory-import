/**
 * The one in-memory state the twins of the three ports share, so a person added through the people store can sign in
 * through the directory and their audit line reads back from the audit trail, as on D1.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Activity } from "@inventory/kernel/Activity"
import { UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { $AccessDomainId } from "./identity.ts"

const $I = $AccessDomainId.create("internal/memory")

const accountFields = { userId: UserId, name: DisplayName, email: AccountEmail }
const memoryAccountFields = { ...accountFields, emailKey: EmailToFind.pipe(S.toType) }

type SeedFields = S.Struct.Type<typeof accountFields>

const accountFromSeed = SchemaGetter.transformEffect((account: SeedFields) =>
  S.decodeEffect(EmailToFind)(account.email).pipe(
    Effect.mapBoth({
      onSuccess: (emailKey) => ({ ...account, emailKey }),
      onFailure: (error) => error.issue
    })
  )
)
const accountToSeed = SchemaGetter.transform(({ userId, name, email }: SeedFields) => ({
  userId,
  name,
  email
}))

/** A sign-in account, including the email key normalized when the twin is seeded. */
export class MemoryAccount extends S.Opaque<MemoryAccount, { readonly brand: unique symbol }>()(
  S.Struct(memoryAccountFields).pipe(
    (row) =>
      row.pipe(
        S.decodeTo(
          S.declare(S.is(row), {
            toCodecArbitrary: (): SchemaAST.Link =>
              S.link<ReturnType<typeof row.make>>()(SeedAccount.from, {
                decode: accountFromSeed,
                encode: accountToSeed
              })
          }).check(
            S.makeFilter(({ email, emailKey }) => O.contains(S.decodeOption(EmailToFind)(email), emailKey), {
              identifier: "MemoryAccountEmailKey",
              title: "Matching email lookup key",
              description: "The lookup key is the normalized form of the account's own email",
              expected: "an email key normalized from this account's email"
            })
          ),
          SchemaTransformation.passthrough()
        )
      ),
    $I.annoteSchema("MemoryAccount", { description: "A sign-in account and its normalized lookup key" })
  )
) {
  /** The fields that make up a memory account. */
  static readonly fields = memoryAccountFields
}
/** The encoded value of `MemoryAccount`, written out: the account row as a seed gives it. */
export declare namespace MemoryAccount {
  export interface Encoded {
    readonly userId: UserId.Encoded
    readonly name: DisplayName.Encoded
    readonly email: AccountEmail.Encoded
    readonly emailKey: EmailToFind
  }
}

/** A seeded account, preserving its email and deriving its normalized lookup key. */
export const SeedAccount = MemoryAccount.pipe(
  S.toType,
  S.encodeTo(S.Struct(accountFields), {
    decode: SchemaGetter.map(accountFromSeed, (account) => MemoryAccount.make(account, { disableChecks: true })),
    encode: accountToSeed
  }),
  $AccessDomainId.create("Access.memory").annoteSchema("SeedAccount", {
    description: "A seeded account, preserving its email and deriving its normalized lookup key"
  })
)

/** A decoded seed account with its derived lookup key. */
export type SeedAccount = typeof SeedAccount.Type
/** The encoded seed account fields supplied to the twin. */
export declare namespace SeedAccount {
  export type Encoded = Pick<MemoryAccount.Encoded, "userId" | "name" | "email">
}

/** A membership row, including its account link and joining time when known. */
export class MemoryMembership extends S.Opaque<MemoryMembership, { readonly brand: unique symbol }>()(
  S.Struct({
    member: Member,
    userId: S.Option(UserId),
    joinedAt: S.Option(S.DateTimeUtc),
    removed: S.Boolean
  }).pipe($I.annoteSchema("MemoryMembership", { description: "A membership row in the access twin" }))
) {
  /** Retains the historical row while ending the account's access. */
  static readonly retire = (row: MemoryMembership): MemoryMembership =>
    MemoryMembership.make({ ...row, removed: true, userId: O.none() })

  /** Updates the role while keeping the membership and its account link. */
  static readonly withRole: {
    (row: MemoryMembership, role: Role): MemoryMembership
    (role: Role): (row: MemoryMembership) => MemoryMembership
  } = dual(2, (row: MemoryMembership, role: Role): MemoryMembership =>
    MemoryMembership.make({ ...row, member: Member.make({ ...row.member, role }) })
  )

  /** Whether the membership has a link to this account. */
  static readonly isLinkedTo: {
    (row: MemoryMembership, userId: UserId): boolean
    (userId: UserId): (row: MemoryMembership) => boolean
  } = dual(2, (row: MemoryMembership, userId: UserId): boolean => O.exists(row.userId, (id) => id === userId))

  /** Whether the membership is current in the given organization. */
  static readonly isCurrentIn: {
    (row: MemoryMembership, organization: Member["organizationId"]): boolean
    (organization: Member["organizationId"]): (row: MemoryMembership) => boolean
  } = dual(
    2,
    (row: MemoryMembership, organization: Member["organizationId"]): boolean =>
      !row.removed && row.member.organizationId === organization
  )
}
/** The encoded value of `MemoryMembership`, written out: the membership row as a seed gives it. */
export declare namespace MemoryMembership {
  export interface Encoded {
    readonly member: Member.Encoded
    readonly userId: O.Option<UserId.Encoded>
    readonly joinedAt: O.Option<DateTime.Utc>
    readonly removed: boolean
  }
}

/** An internal table starts empty when constructed or left out of a seed. */
export const emptyTable = <Schema extends S.Constraint>(row: Schema) =>
  S.Array(row).pipe(S.withConstructorDefault(Effect.succeed([])), S.withDecodingDefaultTypeKey(Effect.succeed([])))

/** Everything the access tables hold, in memory. Memberships are in creation order, and fresh tables are empty. */
export class AccessMemoryState extends S.Opaque<AccessMemoryState, { readonly brand: unique symbol }>()(
  S.Struct({
    accounts: emptyTable(MemoryAccount),
    memberships: emptyTable(MemoryMembership),
    lines: emptyTable(Activity.pipe(S.toType))
  }).pipe($I.annoteSchema("AccessMemoryState", { description: "The access tables in memory, initially empty" }))
) {}
/** The encoded value of `AccessMemoryState`, written out: the tables as a seed gives them, a table left out empty. */
export declare namespace AccessMemoryState {
  export interface Encoded {
    readonly accounts?: ReadonlyArray<MemoryAccount.Encoded>
    readonly memberships?: ReadonlyArray<MemoryMembership.Encoded>
    readonly lines?: ReadonlyArray<Activity>
  }
}

/** What the twins share: one reference to the access tables. */
export interface AccessMemoryRefShape extends Ref.Ref<AccessMemoryState> {}

/** The shared state of the in-memory twins. */
export class AccessMemoryRef extends Context.Service<AccessMemoryRef, AccessMemoryRefShape>()($I`AccessMemoryRef`) {
  /** A fresh state holding `seed`. */
  static readonly layer = (seed: AccessMemoryState) => Layer.effect(AccessMemoryRef, Ref.make(seed))
}
