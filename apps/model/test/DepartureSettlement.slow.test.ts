/**
 * Exercise the real decision finisher and aggregate storage. The memory host normally
 * takes locks, so the fixture supplies the pending plan and the point where it wakes.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as SqlClient from "effect/sql/SqlClient"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"
import * as Kernel from "@alchemy.run/domain/Kernel"
import type { AggregateStore, ImportMeta, ImportResult, ModelHost, StoredEvent } from "@alchemy.run/domain/Platform"
import * as TwoPhase from "@alchemy.run/domain/TwoPhase"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import * as MemberJoined from "@inventory/access-domain/Member/events/MemberJoined.event"
import { OrganizationRecordsD1, departureRun } from "@inventory/access-host/OrganizationRecordsD1"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { ForgetImport } from "@inventory/catalog-domain/Import/ForgetImport.rewrite"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { DepartureRequest, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { ForgetAllowance } from "@inventory/usage-domain/Allowance/ForgetAllowance.rewrite"
import { UsageRecords } from "@inventory/usage-domain/Allowance/UsageRecords.view"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"

import { settlePending, settlementStores } from "../src/DepartureSettlement.host.ts"
import { eraseRecords } from "../src/EraseRecords.host.ts"
import { protectPlatform } from "../src/OrganizationWrites.host.ts"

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

const { Prepared } = Data.taggedEnum<TwoPhase.PrepareResult>()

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
        prepare: () => Effect.succeed(Prepared()),
        commit: () => writeOther,
        abort: () => Effect.die(Invariant.make({ message: "unexpected abort" }))
      }
    },
    receipt: Effect.succeed
  }
  return TwoPhase.finish(drive, plan)
}

class Unacknowledged extends Domain.Model("Unacknowledged", {
  aggregates: [Allowance],
  views: [UsageRecords],
  rewrites: [ForgetAllowance]
}) {}

const loseAcceptedReply = (host: ModelHost): ModelHost => ({
  ...host,
  aggregate: (model, kit) =>
    host.aggregate(model, kit).pipe(
      Effect.map((store) => {
        const send: AggregateStore["send"] = (id, command, meta) =>
          store
            .send(id, command, meta)
            .pipe(
              Effect.tap((result) =>
                "receipt" in result ? Effect.die(Invariant.make({ message: "lost send response" })) : Effect.void
              )
            )
        return { ...store, send }
      })
    )
})

layer(services, { timeout: "60 seconds" })("Lost aggregate reply", (it) => {
  it.effect(
    "keeps no rejected address and erases a committed stream before its delayed directory delivery",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      Layer.Success<typeof services> | Scope.Scope
    > {
      const memory = InMemory.make({ manual: true })
      const provided = yield* Layer.build(memory.layer)
      const platform = Context.get(provided, Domain.Platform)
      const records = yield* OrganizationRecords
      const stores = yield* settlementStores
      const guarded = protectPlatform({
        records,
        stores,
        platform: {
          ...platform,
          model: (model) => platform.model(model).pipe(Effect.map(loseAcceptedReply))
        }
      })
      const active = yield* Layer.build(Unacknowledged.layer(Layer.empty)).pipe(
        Effect.provideContext(Context.add(provided, Domain.Platform, guarded)),
        Effect.orDie
      )
      yield* memory.control.drain
      const client = Context.get(active, Allowance)
      const sql = yield* SqlClient.SqlClient
      const actor = Actor.make({ organizationId, memberId: MemberId.make("ana"), role: "viewer" })
      const rejected = yield* client
        .send(TakeCall.Command.make({ organizationId, purpose: "Suggest" }))
        .pipe(Effect.provideService(CurrentActor, actor), Effect.flip, Effect.orDie)
      assertTrue(TakeCall.NotPermitted.is(rejected))
      const tickets = sql`SELECT stream FROM organizationWriter WHERE organizationId=${organizationId}`.pipe(
        Effect.orDie
      )
      const addresses = sql`SELECT instance FROM organizationRecord WHERE organizationId=${organizationId}`.pipe(
        Effect.orDie
      )
      const noRejectedTicket = yield* tickets
      expect(noRejectedTicket).toEqual([])
      const noRejectedClaim = yield* addresses
      expect(noRejectedClaim).toEqual([])
      const lost = yield* client
        .send(TakeCall.Command.make({ organizationId, purpose: "View" }))
        .pipe(Effect.provideService(CurrentActor, actor), Effect.exit)
      const died = Exit.hasDies(lost)
      assertTrue(died)
      const stored = yield* client.get(organizationId)
      expect(stored).toMatchObject({ status: "Counting", taken: 1 })
      const held = yield* tickets
      expect(held).toEqual([{ stream: `Allowance/${organizationId}` }])
      const undelivered = yield* addresses
      expect(undelivered).toEqual([])
      yield* sql`UPDATE organizationWriter SET admittedAt=unixepoch()-3601 WHERE organizationId=${organizationId}`.pipe(
        Effect.orDie
      )
      const closed = yield* records.close(request)
      expect(closed).toBe(true)
      const run = yield* departureRun
      const settled = yield* run({
        request,
        execute: ({ holder, renew }) => settlePending({ records, request, stores, holder, renew })
      })
      assertSome(settled, O.none())
      const cleared = yield* tickets
      expect(cleared).toEqual([])
      const recovered = yield* addresses
      expect(recovered).toEqual([{ instance: organizationId }])
      const erased = yield* run({
        request,
        execute: ({ holder, renew }) =>
          eraseRecords({
            request,
            records,
            holder,
            renew,
            erase: ({ key, pass }) =>
              client.rewrite(key.organizationId, ForgetAllowance.make({}), { rewriteId: `lost/${pass}` }).pipe(
                Effect.tap(() => memory.control.drain),
                Effect.flatMap((receipt) => client.rewritten(receipt))
              )
          })
      }).pipe(Effect.orDie)
      assertSome(erased, O.none())
      const afterErase = yield* client.get(organizationId)
      expect(afterErase).toMatchObject({ status: "Fresh" })
    })
  )
})

layer(services, { timeout: "60 seconds" })("A foreign import", (it) => {
  it.effect(
    "holds an ownerless nonempty state but settles a deleted import without claiming it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      Layer.Success<typeof services> | Scope.Scope
    > {
      const platform = yield* Domain.Platform
      const definitions = {
        aggregates: [Import],
        rewrites: [ForgetImport],
        views: [],
        policies: [],
        streams: [],
        projections: []
      }
      const kernel = yield* Kernel.make(definitions)
      const host = yield* platform.model({ modelName: "Foreign", id: definitions, sagas: [], legacyData: false })
      const store = yield* host.aggregate(
        Import,
        kernel.aggregateKit(Import, () => Effect.void)
      )
      const append = store.import
      const rewrite = store.rewrite
      assertDefined(append)
      assertDefined(rewrite)
      const staged = yield* kernel.encodeEvent(
        ImportStaged.Event.make({
          organizationId: OrganizationId.make("org_northline"),
          by: "ana",
          rows: 1,
          columns: "sku=A",
          fileName: "other.csv"
        })
      )
      const written = yield* append(importId, [staged], { expectedVersion: 0, commandId: "stage-foreign" })
      assertTrue("receipt" in written)
      const records = yield* OrganizationRecords
      const stream = `Import/${importId}`
      const lost = yield* records
        .write({ organizationId, reads: [stream], run: Effect.fail("lost") })
        .pipe(Effect.flip, Effect.orDie)
      expect(lost).toBe("lost")
      const input = yield* kernel.encodeRewrite(ForgetImport.make({}))
      const removed = yield* rewrite(importId, { name: ForgetImport.rewriteName, input, rewriteId: "remove-foreign" })
      expect(removed).toMatchObject({ changed: 1 })
      const erased = yield* store.state(importId)
      expect(erased).toEqual({ version: 1, state: null })
      const sql = yield* SqlClient.SqlClient
      yield* sql`UPDATE organizationWriter SET admittedAt=unixepoch()-3601 WHERE organizationId=${organizationId}`.pipe(
        Effect.orDie
      )
      const closed = yield* records.close(request)
      expect(closed).toBe(true)
      const stores = yield* settlementStores
      const run = yield* departureRun
      const settle = run({
        request,
        execute: ({ holder, renew }) => settlePending({ request, records, stores, holder, renew })
      })
      // A malformed nonempty snapshot at exactly the same version proves no ownership.
      yield* Ref.update(stores, (current) =>
        HashMap.set(current, "Import", {
          import: append,
          state: () => Effect.succeed({ version: erased.version, state: { status: "Open" } })
        })
      )
      const held = yield* settle
      expect(held).toMatchObject(O.some(O.some({ reason: "StillSettling", stream })))
      yield* Ref.update(stores, (current) => HashMap.set(current, "Import", store))
      const settled = yield* settle
      assertSome(settled, O.none())
      const addresses = yield* records.page({ request, aggregate: "Import" })
      expect(addresses).toEqual([])
      const tickets = yield* sql`SELECT stream FROM organizationWriter WHERE organizationId=${organizationId}`.pipe(
        Effect.orDie
      )
      expect(tickets).toEqual([])
    })
  )
})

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
        assertTrue("receipt" in reply)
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
