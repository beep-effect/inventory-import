/**
 * The founding and add roster reads against the site's D1 tables.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { OrganizationName } from "@inventory/access-domain/Organization/values/OrganizationName.value"
import { AccountMembership, PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { PeopleStoreD1 } from "@inventory/access-host/PeopleStoreD1"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { FoundingAccounts, StoredFounding } from "../../src/server/FoundingAccounts.service.ts"
import { TestAuth, TestDatabase, authStart, settingsLayer, testSettings } from "./support/app.ts"

const App = Layer.mergeAll(FoundingAccounts.layer, PeopleStoreD1).pipe(
  Layer.provide(TestAuth(authStart)),
  Layer.provideMerge(TestDatabase),
  Layer.provide(settingsLayer(testSettings))
)

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")

layer(App)("the stored founding and membership roster", (it) => {
  it.effect(
    "uses the earliest active linked admin with member id breaking a tie, and reads linked rows regardless of removal",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      SqlClient.SqlClient | FoundingAccounts | PeopleStore
    > {
      const sql = yield* SqlClient.SqlClient
      const accounts = yield* FoundingAccounts
      const people = yield* PeopleStore
      yield* sql`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES
        ('usr_later', 'Later', 'later@example.test', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
        ('usr_tied', 'Tied', 'tied@example.test', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
        ('usr_first', 'First', 'first@example.test', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
        ('usr_removed', 'Removed', 'removed@example.test', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`
      yield* sql`INSERT INTO member (id, organizationId, userId, name, role, createdAt, removedAt) VALUES
        ('mem_a_later', ${prairie}, 'usr_later', 'Later', 'admin', '2026-11-04T00:00:00.000Z', NULL),
        ('mem_c_tied', ${prairie}, 'usr_tied', 'Tied', 'admin', '2026-11-03T00:00:00.000Z', NULL),
        ('mem_b_first', ${prairie}, 'usr_first', 'First', 'admin', '2026-11-03T00:00:00.000Z', NULL),
        ('mem_removed', ${prairie}, 'usr_removed', 'Removed', 'admin', '2026-11-02T00:00:00.000Z', '2026-11-05T00:00:00.000Z')`
      // The fixture also has an earlier unlinked admin, Dana, and another organization with no eligible admin.
      const founder = yield* accounts.storedFounding(prairie)
      const empty = yield* accounts.storedFounding(northline)
      const missing = yield* accounts.storedFounding(OrganizationId.make("org_missing"))
      const first = UserId.make("usr_first")
      const removed = UserId.make("usr_removed")
      expect(founder).toEqual(
        O.some(
          StoredFounding.make({
            name: OrganizationName.make("Example Works (test)"),
            memberId: O.some(MemberId.make("mem_b_first")),
            userId: O.some(first)
          })
        )
      )
      expect(empty).toEqual(
        O.some(
          StoredFounding.make({
            name: OrganizationName.make("Sample Supply Co. (test)"),
            memberId: O.none(),
            userId: O.none()
          })
        )
      )
      expect(missing).toEqual(O.none())

      const activeRow = yield* people.membershipOfAccount({ organization: prairie, userId: first })
      const removedRow = yield* people.membershipOfAccount({ organization: prairie, userId: removed })
      const otherRow = yield* people.membershipOfAccount({ organization: northline, userId: first })
      expect(activeRow).toEqual(
        O.some(
          AccountMembership.make({
            memberId: MemberId.make("mem_b_first"),
            role: "admin",
            removed: false
          })
        )
      )
      expect(removedRow).toEqual(
        O.some(
          AccountMembership.make({
            memberId: MemberId.make("mem_removed"),
            role: "admin",
            removed: true
          })
        )
      )
      expect(otherRow).toEqual(O.none())

      // A reservation is available only to its own account, and only until removal.
      const elena = UserId.make("usr_elena")
      yield* sql`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES
        (${elena}, 'Elena', 'elena@sample-supply.test', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`
      const reservation = { organization: northline, userId: elena }
      expect(yield* people.membershipOfAccount(reservation)).toEqual(
        O.some(AccountMembership.make({ memberId: MemberId.make("mem_elena"), role: "admin", removed: false }))
      )
      expect(yield* accounts.storedFounding(northline)).toEqual(
        O.some(
          StoredFounding.make({
            name: OrganizationName.make("Sample Supply Co. (test)"),
            memberId: O.some(MemberId.make("mem_elena")),
            userId: O.some(elena)
          })
        )
      )
      yield* sql`UPDATE member SET removedAt = '2026-11-05T00:00:00.000Z' WHERE id = 'mem_elena'`
      expect(yield* people.membershipOfAccount(reservation)).toEqual(O.none())
      expect(yield* accounts.storedFounding(northline)).toEqual(empty)
    })
  )
})
