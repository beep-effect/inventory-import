/**
 * `PeopleList` in memory: the people of an organization read from the rows `MemberRows` writes to its twin
 * (`MemberRowStore.memory.ts`), so a story and an Api test read back what the projection wrote, as the D1 list reads
 * what the D1 adapter wrote. The one thing not to break: a removed member is not listed, and a list names one
 * organization only.
 *
 * **Details**
 *
 * The twin names an account by its id, so a person's name here is their account's id while linked, and their email is
 * never known.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import type { OrganizationId } from "@inventory/kernel/Ids"

import type { MemberAt, StoredMember } from "./MemberRowStore.memory.ts"
import { MemberRowsMemory } from "./MemberRowStore.memory.ts"
import type { PeopleListShape } from "./PeopleList.port.ts"
import { PeopleList } from "./PeopleList.port.ts"

// By name, then member id: the order D1's list reads in, so a test on the twin sees the app's.
const byName = Order.combine(
  Order.mapInput(Order.String, (person: Person) => person.name),
  Order.mapInput(Order.String, (person: Person) => person.memberId)
)

/** A member's row as the People page shows it, or none once removed. */
const personOf = ([at, row]: readonly [MemberAt, StoredMember]): O.Option<Person> =>
  O.map(row.account, (account) =>
    Person.make({
      memberId: at.memberId,
      userId: row.account,
      name: account,
      email: O.none(),
      role: row.role,
      joinedAt: O.some(row.createdAt)
    })
  )

/**
 * `PeopleList` over the rows `MemberRowsMemory` holds: every member of the organization still linked to an account,
 * by name.
 *
 * @see {@link MemberRowsMemory} for the projected memberships this layer reads
 * @category layers
 */
export const PeopleListMemory: Layer.Layer<PeopleList, never, MemberRowsMemory> = Layer.effect(
  PeopleList,
  Effect.gen(function* () {
    const { ref } = yield* MemberRowsMemory
    const list: PeopleListShape["list"] = Effect.fn("PeopleList.list")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Person>> {
      const state = yield* Ref.get(ref)
      return state.members.pipe(
        HashMap.toEntries,
        A.filter(([at]) => at.organizationId === organization),
        A.map(personOf),
        A.getSomes,
        A.sort(byName)
      )
    })
    return PeopleList.of({ list })
  })
)
