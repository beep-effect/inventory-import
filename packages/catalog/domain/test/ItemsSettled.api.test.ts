/**
 * `ItemsSettled` on the catalog's own model, read through the member's Api on the memory host: the count every open
 * Items page of an organization follows. A real confirm writes its items through the registered `CreateItems`, a real
 * take-back removes them through `TakeBackItems`, and the test holds `ItemRows` back to see which comes first: the
 * stored rows, always. Were the count fed by the press of Confirm or of Take back, it would move while the rows are
 * still held, and the first test would fail.
 *
 * Who may follow it is the view's `validate`: a member of that organization, a viewer included, while the member record
 * still holds them. Said plainly: tests of each case, not a proof. The one thing not to break: an edit of an item and
 * another organization's import leave the count alone, or every open page would read again for nothing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as TestClock from "effect/testing/TestClock"

import type { ClientOf } from "@alchemy.run/domain/Api"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ItemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { columnsByHeading } from "./columnTexts.ts"
import { confirmTable, unstocked } from "./confirmFixture.ts"
import { EveryoneStillIn, noSession, sessionAs } from "./session.ts"
import type { HeldItemRows } from "./support.ts"
import { heldItemRows, nudgeOf, valuesOf } from "./support.ts"

const prairie = "org_prairie"
const northline = "org_northline"
const ana = Actor.make({ organizationId: prairie, memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
// Who follows the count: a colleague who may only read.
const priya = Actor.make({ organizationId: prairie, memberId: "priya", name: "Priya", role: "viewer", agent: O.none() })
// An admin of the second organization: a role is no key to another organization's count.
const elena = Actor.make({
  organizationId: northline,
  memberId: "elena",
  name: "Elena",
  role: "admin",
  agent: O.none()
})

/** One import of the fixture's file: whose it is, and its two ids. */
type Imported = { readonly by: Actor; readonly importId: ImportId; readonly confirmId: ConfirmId }

const anasImport: Imported = {
  by: ana,
  importId: ImportId.make("00000000-0000-4000-8000-000000000261"),
  confirmId: ConfirmId.make("00000000-0000-4000-8000-000000000262")
}
const elenasImport: Imported = {
  by: elena,
  importId: ImportId.make("00000000-0000-4000-8000-000000000263"),
  confirmId: ConfirmId.make("00000000-0000-4000-8000-000000000264")
}

/** A client of each Api, as one session sends through it. */
type Clients = {
  readonly member: ClientOf<typeof CatalogMemberApi>
  readonly server: ClientOf<typeof CatalogServerApi>
}

type World = {
  readonly clientsAs: (session: Layer.Layer<Session>) => Effect.Effect<Clients, never, Scope.Scope>
  readonly plans: Context.Service.Shape<typeof ConfirmPlanStore>
  readonly items: Context.Service.Shape<typeof Item>
  /** The keys of the item rows as the Items page's reads find them. */
  readonly storedKeys: Effect.Effect<ReadonlyArray<string>>
  /** Delivers what is recorded and lets a walk go on: eight rounds of a tenth of a second. */
  readonly settle: Effect.Effect<void>
  /** Takes Priya out of the member record. */
  readonly removePriya: Effect.Effect<void>
}

/** The catalog's model on a manual memory host over `rows`, with a member record Priya can be taken out of. */
const hosted = Effect.fnUntraced(function* (rows: HeldItemRows["layer"]): Effect.fn.Return<World, never, Scope.Scope> {
  const priyaLeft = yield* Ref.make(false)
  const record = SessionLookup.pipe(
    Effect.service,
    Effect.map((inner) =>
      SessionLookup.of({
        ...inner,
        memberNow: Effect.fn("SessionLookup.memberNow")(function* (
          asked: Pick<Member, "id" | "organizationId">
        ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
          const left = yield* Ref.get(priyaLeft)
          return left && asked.id === priya.memberId ? O.none() : yield* inner.memberNow(asked)
        })
      })
    ),
    Layer.effect(SessionLookup),
    Layer.provide(EveryoneStillIn)
  )
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(record),
      Layer.provideMerge(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provideMerge(Layer.provideMerge(HeldItemsMemory, rows)),
      Layer.provide(draftRowsMemory)
    )
  )
  const clientsAs: World["clientsAs"] = Effect.fnUntraced(function* (
    session: Layer.Layer<Session>
  ): Effect.fn.Return<Clients, never, Scope.Scope> {
    const over = Layer.merge(session, Layer.succeedContext(model))
    const member = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
    const server = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
    return {
      member: Context.get(member, CatalogMemberApi.Client),
      server: Context.get(server, CatalogServerApi.Client)
    }
  })
  const round = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
  return {
    clientsAs,
    plans: Context.get(model, ConfirmPlanStore),
    items: Context.get(model, Item),
    storedKeys: Context.get(model, ItemRowsMemory).ref.pipe(
      Ref.get,
      Effect.map((state) => state.rows.pipe(HashMap.keys, A.fromIterable))
    ),
    settle: Effect.repeat(round, { times: 8 }).pipe(Effect.asVoid),
    removePriya: Ref.set(priyaLeft, true)
  }
})

/** Every count a watch of `organization` delivered so far, in order; a key nothing was counted for yet reads 0. */
const countsFollowed = Effect.fnUntraced(function* (input: {
  readonly member: Clients["member"]
  readonly organization: string
}): Effect.fn.Return<Ref.Ref<ReadonlyArray<number>>, never, Scope.Scope> {
  const seen = yield* Ref.make<ReadonlyArray<number>>([])
  yield* input.member.ItemsSettled.watch(input.organization).pipe(
    Stream.runForEach(({ state }) => Ref.update(seen, A.append(P.isNull(state) ? 0 : state.settled))),
    Effect.forkScoped
  )
  return seen
})

/**
 * Stages the fixture's file as `by` and presses Confirm: three new items and one row not imported. Nothing is delivered
 * yet: `settle` lets the items be written.
 */
const confirmed = Effect.fnUntraced(function* (input: {
  readonly world: World
  readonly imported: Imported
}): Effect.fn.Return<Clients, never, Scope.Scope> {
  const { by, importId, confirmId } = input.imported
  const clients = yield* input.world.clientsAs(sessionAs(by))
  const plan = confirmPlan({ draft: importId, review: unstocked, authors: {} })
  yield* input.world.plans
    .stage({
      organizationId: by.organizationId,
      plan: StagedConfirmPlan.make({
        commandId: confirmId,
        seen: 0,
        planAt: 0,
        shown: "reviewed",
        digest: "reviewed",
        plan,
        replacements: []
      })
    })
    .pipe(Effect.orDie)
  const rows = plan.rows.length
  yield* clients.server.BeginUpload({ uploadId: importId, rows, pieces: 1 }).pipe(Effect.orDie)
  yield* clients.server
    .StageImport({ importId, fileName: confirmTable.fileName, rows, columns: columnsByHeading })
    .pipe(Effect.orDie)
  yield* clients.server
    .ConfirmImport({
      importId,
      planId: confirmId,
      seen: 0,
      planAt: 0,
      shown: "reviewed",
      plan: "reviewed",
      created: 3,
      updated: 0,
      already: 0,
      notImported: 1
    })
    .pipe(Effect.orDie)
  return clients
})

/** The first item the fixture's file creates. */
const firstItem = Effect.fromOption(
  A.findFirst(confirmPlan({ draft: anasImport.importId, review: unstocked, authors: {} }).rows, PlannedRow.guards.Ready)
).pipe(
  Effect.map((row) => row.item),
  Effect.orDie
)

describe("ItemsSettled, the count an organization's Items pages follow", () => {
  it.effect(
    "moves once for an import and once for its take-back, each only after the item rows are written or gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const held = yield* heldItemRows()
      const world = yield* hosted(held.layer)
      const watching = yield* world.clientsAs(sessionAs(priya))
      const counts = yield* countsFollowed({ member: watching.member, organization: prairie })
      yield* held.hold
      const asAna = yield* confirmed({ world, imported: anasImport })
      yield* world.settle
      // Confirm is pressed and applied, and the items are stored, but no row of them can be read: nothing is counted.
      const pressed = yield* watching.member.ImportStatus.get(anasImport.importId).pipe(Effect.orDie)
      expect(pressed).toMatchObject({ status: "Imported", writtenAt: 0 })
      const rowsHeld = yield* world.storedKeys
      expect(rowsHeld).toEqual([])
      const countHeld = yield* Ref.get(counts)
      expect(countHeld).toEqual([0])
      // `ItemRows` let through: the organization's next item event hands it the refused batch again.
      yield* held.letThrough
      const item = yield* firstItem
      const nudge = yield* nudgeOf({ organizationId: prairie, item })
      yield* world.items.send(nudge).pipe(Effect.provideService(CurrentActor, ana), Effect.orDie)
      yield* world.settle
      const rowsWritten = yield* world.storedKeys
      expect(rowsWritten).toHaveLength(4)
      const countWritten = yield* Ref.get(counts)
      expect(countWritten).toEqual([0, 1])

      yield* held.hold
      yield* asAna.server
        .TakeBackImport({ importId: anasImport.importId, seen: 1, kept: 0, keptReplaced: 0 })
        .pipe(Effect.orDie)
      yield* world.settle
      // Take back is pressed and applied, but the rows it removes can still be read: nothing more is counted.
      const takenBack = yield* watching.member.ImportStatus.get(anasImport.importId).pipe(Effect.orDie)
      expect(takenBack).toMatchObject({ status: "TakenBack", walkedAt: 0 })
      const rowsLeft = yield* world.storedKeys
      expect(rowsLeft).toHaveLength(4)
      const countLeft = yield* Ref.get(counts)
      expect(countLeft).toEqual([0, 1])
      yield* held.letThrough
      yield* asAna.server
        .RemoveItem({ organizationId: prairie, sku: nudge.sku, after: nudge.version, importId: nudge.importId })
        .pipe(Effect.orDie)
      yield* world.settle
      const rowsGone = yield* world.storedKeys
      expect(rowsGone).toEqual([])
      const countGone = yield* Ref.get(counts)
      expect(countGone).toEqual([0, 1, 2])
    }, Effect.scoped)
  )

  it.effect(
    "does not move for an edit of an item or for another organization's import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const held = yield* heldItemRows()
      const world = yield* hosted(held.layer)
      const watching = yield* world.clientsAs(sessionAs(priya))
      const counts = yield* countsFollowed({ member: watching.member, organization: prairie })
      const asAna = yield* confirmed({ world, imported: anasImport })
      yield* world.settle
      const item = yield* firstItem
      const stored = yield* world.items.get(Item.ref(`${prairie}/${item.sku}`))
      const edited = yield* asAna.member
        .EditItem({
          organizationId: prairie,
          sku: item.sku,
          expect: stored.status === "Stored" ? stored.version : "",
          values: valuesOf({ name: "Crate, edited by Ana", unitCost: "3", quantityOnHand: 4 }),
          aisle: ""
        })
        .pipe(Effect.orDie)
      expect(edited.reply.wrote).toBe(true)
      const asElena = yield* confirmed({ world, imported: elenasImport })
      const elenasCounts = yield* countsFollowed({ member: asElena.member, organization: northline })
      yield* world.settle
      // Both happened, and only the import is told, to its own organization.
      const inNorthline = yield* Ref.get(elenasCounts)
      expect(inNorthline).toEqual([0, 1])
      const inPrairie = yield* Ref.get(counts)
      expect(inPrairie).toEqual([0, 1])
    }, Effect.scoped)
  )

  it.effect(
    "is refused to another organization's member and to nobody signed in, on every read, and ends for a member removed since",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const held = yield* heldItemRows()
      const world = yield* hosted(held.layer)
      const notPermitted = yield* Effect.result(NotPermitted.make({ required: "viewer" }))
      const notSignedIn = yield* Effect.result(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
      for (const [session, refusal] of [
        [sessionAs(elena), notPermitted],
        [noSession, notSignedIn]
      ] as const) {
        const { member } = yield* world.clientsAs(session)
        const { ItemsSettled: reads } = member
        const answers = yield* Effect.forEach(
          [
            reads.get(prairie).pipe(Effect.asVoid),
            reads.snapshot(prairie).pipe(Effect.asVoid),
            reads.watch(prairie).pipe(Stream.runHead, Effect.asVoid)
          ],
          Effect.result,
          { concurrency: 1 }
        )
        expect(answers).toEqual(A.makeBy(3, () => refusal))
      }
      const { member } = yield* world.clientsAs(sessionAs(priya))
      const following = yield* member.ItemsSettled.watch(prairie).pipe(
        Stream.runDrain,
        Effect.result,
        Effect.forkScoped
      )
      yield* world.settle
      yield* world.removePriya
      yield* confirmed({ world, imported: anasImport })
      yield* world.settle
      const ended = yield* Fiber.join(following)
      expect(ended).toEqual(notPermitted)
    }, Effect.scoped)
  )
})
