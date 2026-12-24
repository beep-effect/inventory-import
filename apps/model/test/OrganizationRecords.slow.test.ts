/**
 * Install ownership views on already recorded data, including records missing from current lists.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import * as AccountClaimed from "@inventory/access-domain/MemberAccount/events/AccountClaimed.event"
import * as AccountReleased from "@inventory/access-domain/MemberAccount/events/AccountReleased.event"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import { AccessRecords } from "@inventory/access-domain/People/AccessRecords.view"
import { OrganizationRecordsD1 } from "@inventory/access-host/OrganizationRecordsD1"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import { CatalogRecords } from "@inventory/catalog-domain/Import/CatalogRecords.view"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportRemoved from "@inventory/catalog-domain/Import/events/ImportRemoved.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { Row } from "@inventory/catalog-domain/Row/Row.aggregate"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { DepartureRequest, OrganizationRecordKey, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { eraseRecords } from "../src/EraseRecords.host.ts"
import { fillRecords } from "../src/OrganizationRecords.host.ts"

const aggregates = [Organization, Member, MemberAccount, Import, Row, Group, Item, Upload] as const
class Before extends Domain.Model("RecordReplay", { aggregates }) {}
class After extends Domain.Model("RecordReplay", { aggregates, views: [AccessRecords, CatalogRecords] }) {}

const organizationId = OrganizationId.make("org_prairie")
const request = DepartureRequest.make({ organizationId, slug: organizationId })
const account = `${organizationId}/original-account`
const memberId = MemberId.make("former")
const importId = ImportId.make("00000000-0000-4000-8000-000000000181")
const store = OrganizationRecordsD1.pipe(
  Layer.provide(
    D1Test.layer(
      D1TestOptions.make({
        migrations: new URL("../../inventory/migrations/", import.meta.url),
        seeds: [new URL("../../inventory/seeds/organizations.sql", import.meta.url)]
      })
    )
  )
)

layer(store, { timeout: "60 seconds" })("Historical ownership", (it) => {
  it.effect(
    "recovers a released claim and removed import twice, counting an unowned claim separately",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, OrganizationRecords> {
      const memory = InMemory.make({ manual: true })
      const records = yield* OrganizationRecords
      yield* Effect.scoped(
        Effect.gen(function* () {
          const before = yield* Layer.build(Before.layer(Layer.empty).pipe(Layer.provide(memory.layer)))
          for (const instance of [account, "unscoped"]) {
            yield* Context.get(before, MemberAccount).import(
              MemberAccount.ref(instance),
              [AccountClaimed.Event.make({ memberId }), AccountReleased.Event.make({ memberId })],
              { commandId: `former-${instance}`, expectedVersion: 0 }
            )
          }
          yield* Context.get(before, Import).import(
            Import.ref(importId),
            [
              ImportStaged.Event.make({
                organizationId,
                rows: 2,
                columns: "sku=A",
                by: memberId,
                fileName: "items.csv"
              }),
              ImportRemoved.Event.make({ by: memberId, change: 1 })
            ],
            { commandId: "former-import", expectedVersion: 0 }
          )
          yield* memory.control.drain
        })
      ).pipe(Effect.orDie)
      const closed = yield* records.close(request)
      expect(closed).toBe(true)
      yield* Effect.scoped(
        Effect.gen(function* () {
          const after = yield* Layer.build(After.layer(Layer.empty).pipe(Layer.provide(memory.layer))).pipe(
            Effect.orDie
          )
          yield* memory.control.drain
          const directories = [Context.get(after, AccessRecords), Context.get(after, CatalogRecords)]
          const incomplete = yield* fillRecords({
            directories: [
              {
                history: Effect.succeed({ complete: false }),
                list: Context.get(after, CatalogRecords).list,
                get: Context.get(after, CatalogRecords).get
              }
            ],
            organizationId,
            records
          })
          expect(incomplete).toEqual(O.none())
          const fill = fillRecords({ directories, organizationId, records })
          const first = yield* fill
          const again = yield* fill
          expect(first).toEqual(O.some(1))
          expect(again).toEqual(first)
        })
      )
      const claims = yield* records.page({ request, aggregate: "MemberAccount" })
      const imports = yield* records.page({ request, aggregate: "Import" })
      expect(claims).toEqual([
        OrganizationRecordKey.make({ organizationId, aggregate: "MemberAccount", instance: account })
      ])
      expect(imports).toEqual([OrganizationRecordKey.make({ organizationId, aggregate: "Import", instance: importId })])
      // The model finished the first rewrite but D1 lost its acknowledgement.
      const interrupted = yield* eraseRecords({
        request,
        records: { ...records, acknowledge: () => Effect.fail(StorageUnavailable.make({ during: "Write" })) },
        erase: () => Effect.void
      }).pipe(Effect.flip, Effect.orDie)
      expect(interrupted._tag).toBe("StorageUnavailable")
      const retry = yield* records.page({ request, aggregate: "Import" })
      expect(retry).toEqual(imports)
      const erased = yield* Ref.make<ReadonlyArray<OrganizationRecordKey>>([])
      yield* eraseRecords({
        request,
        records,
        erase: (key) => Ref.update(erased, (previous) => [...previous, key])
      }).pipe(Effect.orDie)
      const acknowledged = yield* Ref.get(erased)
      expect(acknowledged).toEqual([...imports, ...claims])
      const remaining = yield* records.page({ request, aggregate: "MemberAccount" })
      expect(remaining).toEqual([])
    })
  )
})
