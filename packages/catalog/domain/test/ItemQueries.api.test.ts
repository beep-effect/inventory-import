/**
 * The Items page's three queries through `CatalogMemberApi` in process, on the memory host: a member of each
 * organization is answered only that organization's items, whichever query they ask (a member of an organization that
 * holds none is answered no row and a total of zero), and a caller with no session is refused `NotSignedIn` by each.
 * A page and the facets asked with an edit's receipt, on a host that holds `ItemRows` back, answer only once it has
 * written the edit. Said plainly: tests of who is answered what, not a proof; a query has no rule the
 * prover reads.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Identifier } from "@alchemy.run/domain/Aggregate"
import type { CommandIdReused } from "@alchemy.run/domain/Command"
import * as InMemory from "@alchemy.run/domain/InMemory"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import type { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import type { ItemNotFound } from "@inventory/catalog-domain/Item/Item.rejection"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import type { ItemChanged } from "@inventory/catalog-domain/Item/commands/EditItem.command"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ItemRows } from "../src/Item/ItemRows.projection.ts"
import { memoryOnTestClock } from "./memory.ts"
import { told } from "./refusals.ts"
import { CatalogHandlersAnyone, noSession, sessionAs } from "./session.ts"
import { recordOf } from "./support.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})
const elena: Actor = Actor.make({
  organizationId: "org_northline",
  memberId: "elena",
  name: "Elena",
  role: "admin",
  agent: O.none()
})

// A member of an organization with no items at all: whatever the others hold, she is answered nothing and counts none.
const odile: Actor = Actor.make({
  organizationId: "org_coastal",
  memberId: "odile",
  name: "Odile",
  role: "editor",
  agent: O.none()
})

type Model = Layer.Success<ReturnType<typeof Catalog.layer>>
type Member = Context.Service.Shape<typeof CatalogMemberApi.Client>

const firstPage = ItemQuery.make({ page: 1, perPage: 50, sorting: [], filters: [], joinOperator: "and", search: "" })

/** The model on a memory host of its own, with Prairie's two items and Northline's one created and written. */
const hosted = Effect.fn("test.hosted")(function* (): Effect.fn.Return<
  Context.Context<Model>,
  ConsistencyTimeout,
  Scope.Scope
> {
  const memory = yield* memoryOnTestClock
  const model = yield* Layer.build(Catalog.layer(CatalogHandlersAnyone).pipe(Layer.provide(memory.layer)))
  const create = Effect.fn("test.create")(function* (input: {
    readonly actor: Actor
    readonly sku: string
    readonly row: number
  }): Effect.fn.Return<void, ConsistencyTimeout, Identifier<typeof Item> | Model> {
    const items = yield* Item
    const version = `confirm-q/${input.row}/0`
    const receipt = yield* items
      .send(
        CreateItem.Command.make({
          organizationId: input.actor.organizationId,
          sku: input.sku,
          fields: recordOf({ sku: input.sku, name: `Item ${input.sku}`, unitCost: "2.50", quantityOnHand: 4 }),
          version,
          importId,
          confirm: "confirm-q",
          row: input.row,
          part: 0
        }),
        { commandId: version }
      )
      .pipe(Effect.orDie, Effect.provideService(CurrentActor, input.actor))
    yield* ItemRows.caughtUp(receipt)
  }, Effect.provideContext(model))
  yield* create({ actor: ana, sku: "BLT-0042", row: 2 })
  yield* create({ actor: ana, sku: "NUT-0007", row: 3 })
  yield* create({ actor: elena, sku: "PIN-0004", row: 2 })
  return model
})

/** A member's client of `CatalogMemberApi` over the model, as `session` lets them in. */
const clientAs = Effect.fn("test.clientAs")(function* (input: {
  readonly model: Context.Context<Model>
  readonly session: Layer.Layer<Session>
}): Effect.fn.Return<Member, never, Scope.Scope> {
  const over = Layer.merge(input.session, Layer.succeedContext(input.model))
  const member = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
  return Context.get(member, CatalogMemberApi.Client)
})

/** The SKUs each query answers the member, as data, or what it refused. */
const answersOf = Effect.fn("test.answersOf")(function* (client: Member): Effect.fn.Return<{
  readonly page: unknown
  readonly facets: unknown
  readonly bySku: unknown
}> {
  const page = yield* client.ItemsPage(firstPage).pipe(
    Effect.match({
      onFailure: told,
      onSuccess: (read) => ({
        skus: A.sort(
          A.map(read.data, (item) => `${item.sku}`),
          Order.String
        ),
        total: read.total
      })
    })
  )
  const facets = yield* client
    .ItemFacets({})
    .pipe(Effect.match({ onFailure: told, onSuccess: (read) => ({ total: read.total }) }))
  const bySku = yield* client
    .ItemsBySku({})
    .pipe(
      Effect.match({ onFailure: told, onSuccess: (read) => ({ skus: A.map(read.entries, (item) => `${item.sku}`) }) })
    )
  return { page, facets, bySku }
})

describe("The Items page's queries through the member Api", () => {
  it.effect(
    "each member is answered their own organization's items only, none and a total of zero where it holds none, and nobody signed in is refused by each query",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ConsistencyTimeout, Scope.Scope> {
      const model = yield* hosted()
      const asAna = yield* clientAs({ model, session: sessionAs(ana) })
      const asElena = yield* clientAs({ model, session: sessionAs(elena) })
      const asOdile = yield* clientAs({ model, session: sessionAs(odile) })
      const asNobody = yield* clientAs({ model, session: noSession })
      const prairie = yield* answersOf(asAna)
      const northline = yield* answersOf(asElena)
      const coastal = yield* answersOf(asOdile)
      const nobody = yield* answersOf(asNobody)
      expect(prairie).toEqual({
        page: { skus: ["BLT-0042", "NUT-0007"], total: 2 },
        facets: { total: 2 },
        bySku: { skus: ["BLT-0042", "NUT-0007"] }
      })
      expect(northline).toEqual({
        page: { skus: ["PIN-0004"], total: 1 },
        facets: { total: 1 },
        bySku: { skus: ["PIN-0004"] }
      })
      expect(coastal).toEqual({
        page: { skus: [], total: 0 },
        facets: { total: 0 },
        bySku: { skus: [] }
      })
      expect(nobody).toEqual({
        page: { refused: "NotSignedIn" },
        facets: { refused: "NotSignedIn" },
        bySku: { refused: "NotSignedIn" }
      })
    }, Effect.scoped)
  )

  it.effect(
    "a page asked with an edit receipt shows a shelf-only edit and a cleared shelf",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | ConsistencyTimeout
      | NotSignedIn
      | NotPermitted
      | ItemNotFound
      | ItemChanged
      | StorageUnavailable
      | CommandIdReused
      | RpcClientError.RpcClientError,
      Scope.Scope
    > {
      const model = yield* hosted()
      const over = Layer.merge(sessionAs(ana), Layer.succeedContext(model))
      const built = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
      const server = Context.get(built, CatalogServerApi.Client)
      const member = yield* clientAs({ model, session: sessionAs(ana) })
      const locationEdit = {
        organizationId: "org_prairie",
        sku: "BLT-0042",
        fields: recordOf({ sku: "BLT-0042", name: "Steel Bolt, zinc plated", unitCost: "2.50", quantityOnHand: 4 }),
        aisle: "A-12"
      }
      const receipt = yield* server.EditItem(
        { ...locationEdit, expect: "confirm-q/2/0", shelfCode: "B-04-2", version: "e1" },
        { commandId: "e1" }
      )
      const page = yield* member.ItemsPage(firstPage, { atLeast: receipt })
      const bolt = A.findFirst(page.data, (item) => item.sku === "BLT-0042")
      expect(O.map(bolt, (item) => [item.name, item.aisleLabel, item.shelfCode, item.revision])).toEqual(
        O.some(["Steel Bolt, zinc plated", O.some("A-12"), O.some("B-04-2"), 2])
      )

      const cleared = yield* server.EditItem(
        { ...locationEdit, expect: "e1", shelfCode: "", version: "e2" },
        { commandId: "e2" }
      )
      const afterClear = yield* member.ItemsPage(firstPage, { atLeast: cleared })
      const reread = A.findFirst(afterClear.data, (item) => item.sku === "BLT-0042")
      expect(O.map(reread, (item) => [item.shelfCode, item.revision])).toEqual(O.some([O.none(), 3]))
    }, Effect.scoped)
  )

  it.effect(
    "a page and the facets asked with an edit's receipt answer only once ItemRows has written the edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | ConsistencyTimeout
      | NotSignedIn
      | NotPermitted
      | ItemNotFound
      | ItemChanged
      | StorageUnavailable
      | CommandIdReused
      | RpcClientError.RpcClientError,
      Scope.Scope
    > {
      // A manual host: `ItemRows` writes nothing until the test drains it.
      const memory = yield* Effect.clockWith((clock) =>
        Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
      )
      const model = yield* Layer.build(Catalog.layer(CatalogHandlersAnyone).pipe(Layer.provide(memory.layer)))
      const create = Effect.fn("test.createHeld")(function* (): Effect.fn.Return<void, never, Identifier<typeof Item>> {
        const items = yield* Item
        yield* items
          .send(
            CreateItem.Command.make({
              organizationId: "org_prairie",
              sku: "BLT-0042",
              fields: recordOf({ sku: "BLT-0042", name: "Steel Bolt", unitCost: "2.50", quantityOnHand: 4 }),
              version: "confirm-m/2/0",
              importId,
              confirm: "confirm-m",
              row: 2,
              part: 0
            }),
            { commandId: "confirm-m/2/0" }
          )
          .pipe(Effect.orDie, Effect.provideService(CurrentActor, ana))
      }, Effect.provideContext(model))
      yield* create()
      yield* memory.control.drain
      const over = Layer.merge(sessionAs(ana), Layer.succeedContext(model))
      const built = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
      const server = Context.get(built, CatalogServerApi.Client)
      const member = yield* clientAs({ model, session: sessionAs(ana) })
      const receipt = yield* server.EditItem(
        {
          organizationId: "org_prairie",
          sku: "BLT-0042",
          expect: "confirm-m/2/0",
          fields: recordOf({ sku: "BLT-0042", name: "Steel Bolt, zinc plated", unitCost: "9.75", quantityOnHand: 4 }),
          aisle: "A-12",
          shelfCode: "",
          version: "e1"
        },
        { commandId: "e1" }
      )
      const answers = yield* Ref.make(0)
      const answered = answers.pipe(Ref.update(Num.increment))
      const page = yield* member.ItemsPage(firstPage, { atLeast: receipt }).pipe(
        Effect.tap(() => answered),
        Effect.forkScoped
      )
      const facets = yield* member.ItemFacets({}, { atLeast: receipt }).pipe(
        Effect.tap(() => answered),
        Effect.forkScoped
      )
      // Every other fiber has its turns; with ItemRows held, neither read has answered.
      yield* Effect.forEach(A.range(1, 20), () => Effect.yieldNow, { concurrency: 1, discard: true })
      const whileHeld = yield* Ref.get(answers)
      expect(whileHeld).toBe(0)
      yield* memory.control.drain
      const read = yield* Fiber.join(page)
      const counted = yield* Fiber.join(facets)
      const bolt = A.findFirst(read.data, (item) => item.sku === "BLT-0042")
      expect(O.map(bolt, (item) => [item.name, item.aisleLabel, item.revision])).toEqual(
        O.some(["Steel Bolt, zinc plated", O.some("A-12"), 2])
      )
      expect([counted.total, counted.unitCost.max]).toEqual([1, O.some(9.75)])
    }, Effect.scoped)
  )
})
