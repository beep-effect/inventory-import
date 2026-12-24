/**
 * Install ownership views on already recorded data, including records missing from current lists.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"
import type * as Rewrite from "@alchemy.run/domain/Rewrite"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import { ForgetMemberAccount } from "@inventory/access-domain/MemberAccount/ForgetMemberAccount.rewrite"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import * as AccountClaimed from "@inventory/access-domain/MemberAccount/events/AccountClaimed.event"
import * as AccountReleased from "@inventory/access-domain/MemberAccount/events/AccountReleased.event"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import { AccessRecords } from "@inventory/access-domain/People/AccessRecords.view"
import { OrganizationRecordsD1 } from "@inventory/access-host/OrganizationRecordsD1"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import { CatalogRecords } from "@inventory/catalog-domain/Import/CatalogRecords.view"
import { ForgetImport } from "@inventory/catalog-domain/Import/ForgetImport.rewrite"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportRemoved from "@inventory/catalog-domain/Import/events/ImportRemoved.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { Row } from "@inventory/catalog-domain/Row/Row.aggregate"
import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import {
  DepartureRequest,
  OrganizationRecordKey,
  OrganizationRecords,
  directoryKey
} from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { UsageRecords } from "@inventory/usage-domain/Allowance/UsageRecords.view"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"

import { eraseRecords } from "../src/EraseRecords.host.ts"
import { fillRecords, withDirectory } from "../src/OrganizationRecords.host.ts"

class Live extends Domain.Model("RecordLive", { aggregates: [Allowance], views: [UsageRecords] }) {}

const aggregates = [Organization, Member, MemberAccount, Import, Row, Group, Item, Upload] as const
class Before extends Domain.Model("RecordReplay", { aggregates }) {}
class After extends Domain.Model("RecordReplay", {
  aggregates,
  rewrites: [ForgetImport, ForgetMemberAccount],
  views: [AccessRecords, CatalogRecords]
}) {}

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
    "the live command commits before the ownership delivery and survives its failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, OrganizationRecords | Scope.Scope> {
      const memory = InMemory.make({ manual: true })
      const provided = yield* Layer.build(memory.layer)
      const platform = Context.get(provided, Domain.Platform)
      const records = yield* OrganizationRecords
      const attempts = yield* Ref.make(0)
      const failing = {
        ...records,
        remember: () =>
          Ref.update(attempts, Num.increment).pipe(
            Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Write" })))
          )
      }
      const live = Context.add(provided, Domain.Platform, {
        ...platform,
        model: (model) =>
          platform
            .model(model)
            .pipe(Effect.map((host) => ({ ...host, view: withDirectory({ host, records: failing }) })))
      })
      const active = yield* Layer.build(Live.layer(Layer.empty)).pipe(Effect.provideContext(live), Effect.orDie)
      yield* memory.control.drain
      const client = Context.get(active, Allowance)
      const take = client
        .send(TakeCall.Command.make({ organizationId, purpose: "View" }), { commandId: "one-call" })
        .pipe(
          Effect.provideService(CurrentActor, Actor.make({ organizationId, memberId, role: "viewer" })),
          Effect.orDie
        )
      const receipt = yield* take
      const before = yield* Ref.get(attempts)
      expect(before).toBe(0)
      const failure = yield* memory.control.drain.pipe(Effect.sandbox, Effect.flip, Effect.orDie)
      expect(Cause.pretty(failure)).toContain("The ownership delivery cannot commit without its directory entry")
      const tries = yield* Ref.get(attempts)
      expect(tries).toBe(1)
      const again = yield* take
      expect(again).toEqual(receipt)
      const current = yield* client.get(organizationId)
      expect(current).toMatchObject({ status: "Counting", taken: 1 })
    })
  )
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
          const attempts = yield* Ref.make(0)
          const provided = yield* Layer.build(memory.layer)
          const platform = Context.get(provided, Domain.Platform)
          const monitored = {
            ...records,
            remember: Effect.fnUntraced(function* (
              keys: Parameters<typeof records.remember>[0]
            ): Effect.fn.Return<void, StorageUnavailable> {
              if (A.some(keys, (key) => key.instance === importId)) {
                const attempt = yield* Ref.updateAndGet(attempts, Num.increment)
                if (attempt === 1) return yield* StorageUnavailable.make({ during: "Write" })
              }
              yield* records.remember(keys)
            })
          }
          const replay = Context.add(provided, Domain.Platform, {
            ...platform,
            model: (model) =>
              platform
                .model(model)
                .pipe(Effect.map((host) => ({ ...host, view: withDirectory({ host, records: monitored }) })))
          })
          const after = yield* Layer.build(After.layer(Layer.empty)).pipe(Effect.provideContext(replay), Effect.orDie)
          const catalog = Context.get(after, CatalogRecords)
          const directories = [Context.get(after, AccessRecords), catalog]
          const fill = fillRecords({ directories, records })
          const beforeFill = yield* fill
          expect(beforeFill).toEqual(O.none())
          // Stop at the failed delivery before allowing the scanner to retry.
          while ((yield* Ref.get(attempts)) === 0) {
            const ran = yield* memory.control.step
            expect(ran).toBe(true)
          }
          const incomplete = yield* catalog.history
          expect(incomplete.complete).toBe(false)
          const absent = yield* records.page({ request, aggregate: "Import" })
          expect(absent).toEqual([])
          yield* memory.control.drain
          const tries = yield* Ref.get(attempts)
          expect(tries).toBeGreaterThanOrEqual(2)
          const first = yield* fill
          const again = yield* fill
          expect(first).toEqual(O.some(1))
          expect(again).toEqual(first)
          const importsClient = Context.get(after, Import)
          const memberClient = Context.get(after, MemberAccount)
          const erase = Effect.fnUntraced(function* ({
            key,
            pass
          }: {
            readonly key: OrganizationRecordKey
            readonly pass: number
          }): Effect.fn.Return<void, Rewrite.InvariantBroken | Domain.ConsistencyTimeout> {
            const options = { rewriteId: `departure/retry/${pass}` }
            if (key.aggregate === "Import") {
              const receipt = yield* importsClient.rewrite(importId, ForgetImport.make({}), options)
              yield* memory.control.drain
              yield* importsClient.rewritten(receipt)
            } else {
              const receipt = yield* memberClient.rewrite(key.instance, ForgetMemberAccount.make({}), options)
              yield* memory.control.drain
              yield* memberClient.rewritten(receipt)
            }
          })
          const claims = yield* records.page({ request, aggregate: "MemberAccount" })
          const imports = yield* records.page({ request, aggregate: "Import" })
          expect(claims).toEqual([
            OrganizationRecordKey.make({ organizationId, aggregate: "MemberAccount", instance: account })
          ])
          expect(imports).toEqual([
            OrganizationRecordKey.make({ organizationId, aggregate: "Import", instance: importId })
          ])
          // The model finished the first rewrite but D1 lost its acknowledgement.
          const interrupted = yield* eraseRecords({
            request,
            renew: Effect.void,
            records: { ...records, acknowledge: () => Effect.fail(StorageUnavailable.make({ during: "Write" })) },
            erase
          }).pipe(Effect.flip, Effect.orDie)
          expect(interrupted).toEqual(StorageUnavailable.make({ during: "Write" }))
          const retry = yield* records.page({ request, aggregate: "Import" })
          expect(retry).toEqual(imports)
          const erased = yield* Ref.make<ReadonlyArray<OrganizationRecordKey>>([])
          yield* eraseRecords({
            request,
            renew: Effect.void,
            records,
            erase: (input) =>
              erase(input).pipe(Effect.andThen(Ref.update(erased, (previous) => [...previous, input.key])))
          }).pipe(Effect.orDie)
          const acknowledged = yield* Ref.get(erased)
          expect(acknowledged).toEqual([...imports, ...claims, ...imports, ...claims])
          const remaining = yield* records.page({ request, aggregate: "MemberAccount" })
          expect(remaining).toEqual([])
          yield* records.remember([...imports, ...claims])
          const reinstated = yield* records.page({ request, aggregate: "Import" })
          expect(reinstated).toEqual([])
          const state = yield* importsClient.get(importId)
          expect(state.status).toBe("Unstaged")
          const former = yield* catalog.list(
            directoryKey({ source: { aggregate: "Import", id: importId }, owner: organizationId }),
            { after: 0, take: 2 }
          )
          expect(former.entries).toEqual([])
          const row = Context.get(after, Row)
          const ids = A.makeBy(257, (n) => `${importId}/${n}`)
          for (const id of ids) {
            yield* row
              .import(
                Row.ref(id),
                [
                  RowDecided.Event.make({
                    organizationId,
                    importId,
                    change: 1,
                    by: memberId,
                    step: "first",
                    flags: "{}",
                    madeOn: 1,
                    label: "Keep"
                  })
                ],
                { commandId: `import-${id}` }
              )
              .pipe(Effect.orDie)
          }
          yield* memory.control.drain
          for (const id of ids) {
            const page = yield* catalog.list(
              directoryKey({ source: { aggregate: "Row", id }, owner: organizationId }),
              { after: 0, take: 2 }
            )
            expect(page.entries).toHaveLength(1)
          }
        })
      )
    })
  )
})
