/**
 * {@link PeopleStore} for an organization's people on D1 and Better Auth. `find`, `accountOf` and `accountByEmail` read
 * through Better Auth's adapter, `list` as {@link PeopleList} reads it, the read the access model's `People` query
 * makes. Nothing here writes: the access model records a change of a member, and `MemberRowStoreD1` writes the rows.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"

import { and, desc, eq, isNull, or } from "drizzle-orm"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { PeopleList } from "@inventory/access-domain/People/PeopleList.port"
import type { PeopleStoreShape } from "@inventory/access-domain/People/PeopleStore.port"
import { AccountMembership, PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import type { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { member } from "./Member.table.ts"
import { PeopleListD1 } from "./PeopleList.adapter.ts"
import { ReservedTestAccounts } from "./TestAccounts.config.ts"
import type { StoredMember, StoredUser } from "./internal/authRead.ts"
import { AuthModels, findAuthRow, personOfMember } from "./internal/authRead.ts"
import { readRefused } from "./internal/storage.ts"

/**
 * {@link PeopleStore} over `member` and `user`. Reads go through Better Auth's adapter. A removed member's row stays,
 * unlinked from its account, and no read here returns it as a current member.
 *
 * @category layers
 */
export const PeopleStoreD1: Layer.Layer<PeopleStore, never, BetterAuth | D1Client.D1Client> = Layer.effect(
  PeopleStore,
  Effect.gen(function* () {
    const auth = yield* BetterAuth
    const people = yield* PeopleList
    const reservations = yield* ReservedTestAccounts
    const query = yield* drizzleReads

    const hydratePerson = Effect.fnUntraced(function* (
      found: O.Option<StoredMember>
    ): Effect.fn.Return<O.Option<Person>, BetterAuthError | S.SchemaError> {
      if (O.isNone(found)) return O.none()
      const row = found.value
      let user: O.Option<StoredUser> = O.none()
      if (O.isSome(row.userId)) {
        user = yield* findAuthRow({
          adapter: auth.adapter,
          spec: AuthModels.user,
          where: [{ field: "id", value: row.userId.value }]
        })
      }
      const person = yield* personOfMember({ member: row, user })
      return O.some(person)
    })

    const find: PeopleStoreShape["find"] = Effect.fn("People.one")(function* (scope: {
      readonly organization: OrganizationId
      readonly member: MemberId
    }): Effect.fn.Return<O.Option<Person>, StorageUnavailable> {
      // Made from ids already read, checked again, so nothing is refused here.
      return yield* findAuthRow({
        adapter: auth.adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: scope.organization },
          { field: "id", value: scope.member },
          { field: "removedAt", value: null }
        ]
      }).pipe(Effect.flatMap(hydratePerson), readRefused("People.one"))
    })

    const accountOf: PeopleStoreShape["accountOf"] = Effect.fn("People.accountOf")(function* (scope: {
      readonly organization: OrganizationId
      readonly member: MemberId
    }): Effect.fn.Return<O.Option<UserId>, StorageUnavailable> {
      return yield* findAuthRow({
        adapter: auth.adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: scope.organization },
          { field: "id", value: scope.member },
          { field: "removedAt", value: null }
        ]
      }).pipe(Effect.map(O.flatMap((row) => row.userId)), readRefused("People.accountOf"))
    })

    // Founding and AddMember both adopt the reserved ids of a fresh rehearsal. A current
    // account link wins. Never offer a removed row or a row that belongs to another account.
    const membershipOfAccount: PeopleStoreShape["membershipOfAccount"] = (scope) => {
      const reserved = A.findFirst(reservations, (account) => account.userId === scope.userId).pipe(
        O.flatMap((account) => A.findFirst(account.memberships, (row) => row.organizationId === scope.organization))
      )
      const linked = eq(member.userId, scope.userId)
      const eligible = O.match(reserved, {
        onNone: () => linked,
        onSome: (row) => or(linked, and(eq(member.id, row.memberId), isNull(member.userId), isNull(member.removedAt)))
      })
      return query((db) =>
        db
          .select({ memberId: member.id, role: member.role, removedAt: member.removedAt })
          .from(member)
          .where(and(eq(member.organizationId, scope.organization), eligible))
          .orderBy(desc(member.userId))
          .limit(1)
      ).pipe(
        Effect.map(A.head),
        Effect.flatMap(
          O.match({
            onNone: () => Effect.succeedNone,
            onSome: ({ memberId, role, removedAt }) =>
              AccountMembership.decodeUnknownEffect({
                memberId,
                role,
                removed: O.isSome(O.fromNullOr(removedAt))
              }).pipe(Effect.asSome)
          })
        ),
        readRefused("People.membershipOfAccount")
      )
    }

    // The People page's list is the one `PeopleList` reads, which the access model's `People` query reads too.
    const list: PeopleStoreShape["list"] = Effect.fn("People.list")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Person>, StorageUnavailable> {
      return yield* people.list(organization)
    })
    const accountByEmail: PeopleStoreShape["accountByEmail"] = Effect.fn("People.accountByEmail")(function* (
      email: AccountEmail
    ): Effect.fn.Return<O.Option<Account>, StorageUnavailable> {
      return yield* findAuthRow({
        adapter: auth.adapter,
        spec: AuthModels.user,
        where: [{ field: "email", value: Redacted.value(email), mode: "insensitive" }]
      }).pipe(
        Effect.map(O.map((found) => Account.make({ userId: found.id, name: found.name }))),
        readRefused("People.accountByEmail")
      )
    })

    return PeopleStore.of({
      find,
      list,
      accountOf,
      membershipOfAccount,
      accountByEmail
    })
  })
).pipe(Layer.provide(Drizzle.layer), Layer.provide(PeopleListD1))
