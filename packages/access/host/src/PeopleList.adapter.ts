/**
 * An organization's people read through Better Auth's adapter: the member rows that are not removed, each named by
 * its account when linked, by name, then by member id. {@link PeopleList} supplies the read both the People page
 * (`PeopleStore.list`) and the access model's `People` query make, so the two answer alike. The one thing not to
 * break: every read names the organization, so none reads another's people.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import type * as S from "effect/Schema"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { PeopleListShape } from "@inventory/access-domain/People/PeopleList.port"
import { PeopleList } from "@inventory/access-domain/People/PeopleList.port"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { AuthModels, findAuthRows, personOfMember, usersForMembers } from "./internal/authRead.ts"
import { readRefused } from "./internal/storage.ts"

// By name, then member id: the order the People page reads in.
const personOrder: Order.Order<Person> = Order.combine(
  Order.mapInput(Order.String, (person) => person.name),
  Order.mapInput(Order.String, (person) => person.memberId)
)

/**
 * {@link PeopleList} over Better Auth's `member` and `user` models, read through its adapter.
 *
 * **Details**
 *
 * One read of the organization's rows that are not removed, one of their accounts, then each row named by its
 * account's name, else the name stored on it. The membership supplies the account id in either case.
 *
 * **Gotchas**
 *
 * A row with neither an account's name nor a stored name dies: right code never writes one.
 *
 * @category layers
 */
export const PeopleListD1: Layer.Layer<PeopleList, never, BetterAuth> = Layer.effect(
  PeopleList,
  Effect.gen(function* () {
    const auth = yield* BetterAuth

    const read = Effect.fnUntraced(function* (
      organization: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Person>, BetterAuthError | S.SchemaError> {
      const rows = yield* findAuthRows({
        adapter: auth.adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: organization },
          { field: "removedAt", value: null }
        ]
      })
      if (!A.isReadonlyArrayNonEmpty(rows)) return []
      const users = yield* usersForMembers({ adapter: auth.adapter, rows })
      const people = yield* Effect.forEach(
        rows,
        (row) => personOfMember({ member: row, user: row.userId.pipe(O.flatMap((id) => R.get(users, id))) }),
        { concurrency: 1 }
      )
      return A.sort(people, personOrder)
    })

    const list: PeopleListShape["list"] = Effect.fn("PeopleList.list")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Person>, StorageUnavailable> {
      return yield* read(organization).pipe(readRefused("People.list"))
    })
    return PeopleList.of({ list })
  })
)
