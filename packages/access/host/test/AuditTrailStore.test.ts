/**
 * The audit trail orders people changes by the time their handlers recorded them.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { changeRole } from "@inventory/access-domain/People/People.handler"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { AuditTrailStoreD1 } from "../src/AuditTrailStore.adapter.ts"
import { PeopleStoreD1 } from "../src/PeopleStore.adapter.ts"

const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})
const database = D1Test.sqliteLayer(
  D1TestOptions.make({
    migrations: new URL("../../../../apps/inventory/migrations/", import.meta.url),
    seeds: [new URL("../../../../apps/inventory/seeds/organizations.sql", import.meta.url)]
  })
)
const Stores = Layer.mergeAll(
  AuditTrailStoreD1,
  PeopleStoreD1,
  Layer.succeed(CurrentActor, dana),
  SecureRandom.layerWebCrypto
).pipe(Layer.provide(database))

layer(Stores)("the audit trail adapter on SQLite", (it) => {
  it.effect(
    "lists the newer role change first with its own createdAt",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof changeRole>>,
      AuditTrailStore | PeopleStore | CurrentActor | SecureRandom.SecureRandom
    > {
      const earlier = Date.UTC(2026, 10, 29)
      yield* TestClock.setTime(earlier)
      const member = MemberId.make("mem_marcus")
      yield* changeRole({ member, command: ChangeRole.make({ role: "viewer" }) })
      yield* TestClock.adjust("1 second")
      yield* changeRole({ member, command: ChangeRole.make({ role: "editor" }) })

      const store = yield* AuditTrailStore
      const lines = yield* store.recent(dana.organizationId)
      expect(A.map(lines, ({ detail, createdAt }) => [detail, DateTime.toEpochMillis(createdAt)])).toEqual([
        ["Marcus Oyelaran: viewer to editor", earlier + 1_000],
        ["Marcus Oyelaran: editor to viewer", earlier]
      ])
    })
  )
})
