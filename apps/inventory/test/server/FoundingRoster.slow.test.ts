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

import { D1Test } from "@beep/d1/D1Test"

import { OrganizationName } from "@inventory/access-domain/Organization/values/OrganizationName.value"
import { AccountMembership, PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { testAccountReservations } from "@inventory/access-host/Config"
import { PeopleStoreD1 } from "@inventory/access-host/PeopleStoreD1"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { FoundingAccounts, StoredFounding } from "../../src/server/FoundingAccounts.service.ts"
import { TestAuth, TestDatabase, authStart, settingsLayer, testSettings } from "./support/app.ts"

const roster = (production: boolean) =>
  Layer.mergeAll(FoundingAccounts.layer, PeopleStoreD1).pipe(
    Layer.provide(testAccountReservations({ production })),
    Layer.provide(TestAuth({ ...authStart, production })),
    Layer.provideMerge(TestDatabase)
  )

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")

const App = roster(false).pipe(Layer.provide(settingsLayer(testSettings)))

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
        (${elena}, 'Elena', 'elena@sample-supply.test', 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`
      const unverified = yield* accounts.storedFounding(northline)
      expect(unverified).toEqual(empty)
      yield* sql`UPDATE "user" SET emailVerified = 1, email = 'other@example.test' WHERE id = ${elena}`
      const differentAddress = yield* accounts.storedFounding(northline)
      expect(differentAddress).toEqual(empty)
      yield* sql`UPDATE "user" SET email = 'elena@sample-supply.test' WHERE id = ${elena}`
      const reservation = { organization: northline, userId: elena }
      const eligible = yield* people.membershipOfAccount(reservation)
      expect(eligible).toEqual(
        O.some(AccountMembership.make({ memberId: MemberId.make("mem_elena"), role: "admin", removed: false }))
      )
      const verified = yield* accounts.storedFounding(northline)
      expect(verified).toEqual(
        O.some(
          StoredFounding.make({
            name: OrganizationName.make("Sample Supply Co. (test)"),
            memberId: O.some(MemberId.make("mem_elena")),
            userId: O.some(elena)
          })
        )
      )
      yield* sql`UPDATE member SET removedAt = '2026-11-05T00:00:00.000Z' WHERE id = 'mem_elena'`
      const withdrawn = yield* people.membershipOfAccount(reservation)
      expect(withdrawn).toEqual(O.none())
      const afterRemoval = yield* accounts.storedFounding(northline)
      expect(afterRemoval).toEqual(empty)
    })
  )
})

// Both builds have the same verified accounts and six never-linked reservations in D1.
// Only the rehearsal has a stage password. Production must ignore even matching ids.
const credentials = D1Test.seed(new URL("../../seeds/accounts.sql", import.meta.url)).pipe(
  Layer.orDie,
  Layer.provide(TestDatabase)
)
for (const rehearsal of [false, true]) {
  const settings = rehearsal ? { ...testSettings, TEST_ACCOUNT_PASSWORD: "synthetic-rehearsal-password" } : testSettings
  const stage = Layer.merge(roster(true), credentials).pipe(Layer.provide(settingsLayer(settings)))
  layer(stage)(rehearsal ? "a rehearsal with a stage password" : "production with matching test rows", (it) => {
    it.effect(
      "offers the unlinked first admin only in rehearsal",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, FoundingAccounts> {
        const accounts = yield* FoundingAccounts
        const founding = yield* accounts.storedFounding(prairie)
        expect(founding).toEqual(
          O.some(
            StoredFounding.make({
              name: OrganizationName.make("Example Works (test)"),
              memberId: rehearsal ? O.some(MemberId.make("mem_dana")) : O.none(),
              userId: rehearsal ? O.some(UserId.make("usr_dana")) : O.none()
            })
          )
        )
      })
    )
    it.effect(
      "offers a reserved member id for an ordinary add only in rehearsal",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, PeopleStore> {
        const people = yield* PeopleStore
        const row = yield* people.membershipOfAccount({ organization: prairie, userId: UserId.make("usr_marcus") })
        expect(row).toEqual(
          rehearsal
            ? O.some(AccountMembership.make({ memberId: MemberId.make("mem_marcus"), role: "editor", removed: false }))
            : O.none()
        )
      })
    )
  })
}
