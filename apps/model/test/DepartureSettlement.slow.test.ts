/**
 * Exercise the real decision finisher and aggregate storage. The memory host normally
 * takes locks, so the fixture supplies the pending plan and the point where it wakes.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as SqlClient from "effect/sql/SqlClient"

import * as Domain from "@alchemy.run/domain"
import * as Kernel from "@alchemy.run/domain/Kernel"
import type { AggregateStore, ImportMeta, ImportResult, StoredEvent } from "@alchemy.run/domain/Platform"
import * as TwoPhase from "@alchemy.run/domain/TwoPhase"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import * as MemberJoined from "@inventory/access-domain/Member/events/MemberJoined.event"
import { OrganizationRecordsD1, departureRun } from "@inventory/access-host/OrganizationRecordsD1"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { MemberId, UserId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { DepartureRequest, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { settlementStores, settlePending } from "../src/DepartureSettlement.host.ts"
import { eraseRecords } from "../src/EraseRecords.host.ts"

const database = D1Test.layer(
  D1TestOptions.make({
    migrations: new URL("../../inventory/migrations/", import.meta.url),
    seeds: [new URL("../../inventory/seeds/organizations.sql", import.meta.url)]
  })
)
const services = Layer.mergeAll(OrganizationRecordsD1, Drizzle.layer, Domain.InMemory).pipe(
  Layer.provideMerge(database)
)
const organizationId = OrganizationId.make("org_prairie")
const request = DepartureRequest.make({ organizationId, slug: organizationId })
const importId = ImportId.make("00000000-0000-4000-8000-000000000181")
const groupId = `${importId}/g1`
const first = `${organizationId}/a`
const second = `${organizationId}/z`
const unused = `${organizationId}/unused`
const other = `org_northline/x`

const hold = ({
  primary,
  participant,
  writePrimary,
  writeOther
}: {
  readonly primary: TwoPhase.Address
  readonly participant: TwoPhase.Address
  readonly writePrimary: Effect.Effect<void>
  readonly writeOther: Effect.Effect<void>
}) => {
  const plan: TwoPhase.Plan = {
    primary,
    txId: primary.id,
    events: [],
    version: 0,
    commandId: primary.id,
    now: 0,
    correlationId: primary.id,
    others: [{ ...participant, events: [], version: 0 }],
    receipt: { commits: [], events: [], reply: null }
  }
  const drive: TwoPhase.Drive = {
    primary: {
      read: () => Effect.die(Invariant.make({ message: "unexpected read" })),
      hold: () => Effect.die(Invariant.make({ message: "already held" })),
      commit: () => Effect.as(writePrimary, "Committed" as const),
      abort: () => Effect.die(Invariant.make({ message: "unexpected abort" })),
      delivered: () => Effect.void
    },
    participant: (address) => {
      expect(address.id).toBe(participant.id)
      return {
        read: Effect.die(Invariant.make({ message: "unexpected read" })),
        prepare: () => Effect.succeed({ _tag: "Prepared" }),
        commit: () => writeOther,
        abort: () => Effect.die(Invariant.make({ message: "unexpected abort" }))
      }
    },
    receipt: Effect.succeed
  }
  return TwoPhase.finish(drive, plan)
}

layer(services, { timeout: "60 seconds" })("Departure settlement", (it) => {
  it.effect(
    "finishes Group before Import and the lesser Member before the other, then revisits all participants",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      Layer.Success<typeof services> | Scope.Scope
    > {
      const platform = yield* Domain.Platform
      const definitions = { aggregates: [Member, Group, Import], views: [], policies: [], streams: [], projections: [] }
      const kernel = yield* Kernel.make(definitions)
      const host = yield* platform.model({ modelName: "Held", id: definitions, sagas: [], legacyData: false })
      const stores = yield* settlementStores
      const records = yield* OrganizationRecords
      const sql = yield* SqlClient.SqlClient
      const probes: Array<string> = []
      const pending = [
        `Member/${second}`,
        `Import/${importId}`,
        `Member/${unused}`,
        `Member/${other}`,
        `Group/${groupId}`,
        `Member/${first}`
      ]
      const interrupted = yield* records
        .write({ organizationId, reads: pending, run: Effect.fail("lost") })
        .pipe(Effect.flip, Effect.orDie)
      expect(interrupted).toBe("lost")
      const locked = yield* records.close(request)
      expect(locked).toBe(false)
      yield* sql`UPDATE organizationWriter SET admittedAt=unixepoch()-3601`.pipe(Effect.orDie)
      const closed = yield* records.close(request)
      expect(closed).toBe(true)
      const member = yield* host.aggregate(
        Member,
        kernel.aggregateKit(Member, () => Effect.void)
      )
      const group = yield* host.aggregate(
        Group,
        kernel.aggregateKit(Group, () => Effect.void)
      )
      const imports = yield* host.aggregate(
        Import,
        kernel.aggregateKit(Import, () => Effect.void)
      )
      const append = Effect.fnUntraced(function* ({
        store,
        id,
        event
      }: {
        readonly store: AggregateStore
        readonly id: string
        readonly event: { readonly _tag: string }
      }): Effect.fn.Return<void> {
        const write = store.import
        assertDefined(write)
        const encoded = yield* kernel.encodeEvent(event)
        const reply = yield* write(id, [encoded], { commandId: `commit/${id}`, expectedVersion: 0 })
        expect(reply._tag).toBe("Imported")
      })
      const join = (id: string) =>
        append({
          store: member,
          id,
          event: MemberJoined.Event.make({
            organizationId: id === other ? OrganizationId.make("org_northline") : organizationId,
            memberId: MemberId.make(id === second ? "z" : id === other ? "x" : "a"),
            role: "admin",
            userId: UserId.make("shared")
          })
        })
      yield* join(other)
      const people = hold({
        primary: { aggregate: "Member", id: first },
        participant: { aggregate: "Member", id: second },
        writePrimary: join(first),
        writeOther: join(second)
      })
      const review = hold({
        primary: { aggregate: "Group", id: groupId },
        participant: { aggregate: "Import", id: importId },
        writePrimary: append({
          store: group,
          id: groupId,
          event: GroupDecided.Event.make({
            importId,
            organizationId,
            change: 1,
            by: "ana",
            step: "g1",
            patch: "{}",
            rows: "[]",
            count: 2,
            madeOn: 1,
            label: "Fill",
            under: 0
          })
        }),
        writeOther: append({
          store: imports,
          id: importId,
          event: ImportStaged.Event.make({
            organizationId,
            rows: 2,
            columns: "sku=A",
            by: "ana",
            fileName: "items.csv"
          })
        })
      })
      const snapshot = Effect.fnUntraced(function* ({
        store,
        id
      }: {
        readonly store: AggregateStore
        readonly id: string
      }): Effect.fn.Return<{
        readonly state: { readonly state: unknown; readonly version: number }
        readonly events: ReadonlyArray<StoredEvent>
      }> {
        const events = store.events
        assertDefined(events)
        return { state: yield* store.state(id), events: yield* events(id) }
      })
      const before = yield* snapshot({ store: member, id: other })
      expect(before.events).toHaveLength(1)
      let uncertain = true
      for (const [name, store] of [
        ["Member", member],
        ["Group", group],
        ["Import", imports]
      ] as const) {
        const write = store.import
        assertDefined(write)
        const inspect = Effect.fnUntraced(function* ({
          id,
          events,
          meta
        }: {
          readonly id: string
          readonly events: ReadonlyArray<unknown>
          readonly meta: ImportMeta
        }): Effect.fn.Return<ImportResult> {
          expect(events).toEqual([])
          expect(meta.expectedVersion).toBe(-1)
          if (uncertain) return yield* Effect.die(Invariant.make({ message: "no response" }))
          probes.push(`${name}/${id}`)
          if (id === groupId) yield* review
          if (id === first) yield* people
          const settled = yield* snapshot({ store, id })
          const result = yield* write(id, events, meta)
          const after = yield* snapshot({ store, id })
          expect(after).toEqual(settled)
          const receipt = yield* store.receipt(id, { commandId: meta.commandId, fingerprint: "probe" })
          expect(receipt).toBeUndefined()
          return result
        })
        yield* Ref.update(stores, (current) =>
          HashMap.set(current, name, {
            state: store.state,
            import: (id, events, meta) => inspect({ id, events, meta })
          })
        )
      }
      const run = yield* departureRun
      const settle = run({
        request,
        execute: ({ holder, renew }) => settlePending({ request, records, stores, holder, renew })
      })
      const stopped = yield* settle
      expect(stopped).toMatchObject(O.some(O.some({ reason: "StillSettling", stream: `Group/${groupId}` })))
      uncertain = false
      const ready = yield* settle
      assertSome(ready, O.none())
      expect(probes).toEqual([
        `Group/${groupId}`,
        `Import/${importId}`,
        `Member/${other}`,
        `Member/${first}`,
        `Member/${unused}`,
        `Member/${second}`
      ])
      const foreign = yield* snapshot({ store: member, id: other })
      expect(foreign).toEqual(before)
      const empty = yield* snapshot({ store: member, id: unused })
      expect(empty.events).toEqual([])
      const erased: Array<string> = []
      const done = yield* run({
        request,
        execute: ({ holder, renew }) =>
          eraseRecords({
            request,
            records,
            holder,
            renew,
            erase: ({ key, pass }) =>
              Effect.sync(() => {
                erased.push(`${pass}:${key.aggregate}/${key.instance}`)
              })
          })
      }).pipe(Effect.orDie)
      assertSome(done, O.none())
      expect(erased).toEqual(
        A.flatMap([1, 2], (pass) => [
          `${pass}:Group/${groupId}`,
          `${pass}:Import/${importId}`,
          `${pass}:Member/${first}`,
          `${pass}:Member/${second}`
        ])
      )
    })
  )
})
