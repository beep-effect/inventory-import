/**
 * The one in-memory state the twins of the three ports share, so a person added through the people store can sign in
 * through the directory and their audit line reads back from the audit trail, as on D1.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Activity } from "@inventory/kernel/Activity"
import { UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { $AccessDomainId } from "./identity.ts"

const $I = $AccessDomainId.create("internal/memory")

/** A sign-in account, including the email key normalized when the twin is seeded. */
export class MemoryAccount extends S.Opaque<MemoryAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId,
    name: DisplayName,
    email: AccountEmail,
    emailKey: EmailToFind.pipe(S.toType, S.check(S.isTrimmed(), S.isLowercased()))
  }).pipe($I.annoteSchema("MemoryAccount", { description: "A sign-in account and its normalized lookup key" }))
) {}
/** The encoded value of `MemoryAccount`, written out: the account row as a seed gives it. */
export declare namespace MemoryAccount {
  export interface Encoded {
    readonly userId: UserId.Encoded
    readonly name: DisplayName.Encoded
    readonly email: AccountEmail.Encoded
    readonly emailKey: EmailToFind
  }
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

const emptyTable = <Schema extends S.Constraint>(row: Schema) =>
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
