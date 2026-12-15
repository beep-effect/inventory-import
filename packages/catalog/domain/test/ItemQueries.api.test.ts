/**
 * The Items page's three queries through `CatalogMemberApi` in process, on the memory host: a member of each
 * organization is answered only that organization's items, whichever query they ask, and a caller with no session is
 * refused `NotSignedIn` by each. Said plainly: tests of who is answered what, not a proof; a query has no rule the
 * prover reads.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Scope from "effect/Scope"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Identifier } from "@alchemy.run/domain/Aggregate"
import type { CommandIdReused } from "@alchemy.run/domain/Command"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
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
import { ItemRows } from "@inventory/catalog-domain/Item/ItemRows.projection"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import type { ItemChanged } from "@inventory/catalog-domain/Item/commands/EditItem.command"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { memoryOnTestClock } from "./memory.ts"
import { told } from "./refusals.ts"
import { CatalogHandlersAnyone, noSession, sessionAs } from "./session.ts"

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

type Model = Layer.Success<ReturnType<typeof Catalog.layer>>
type Member = Context.Service.Shape<typeof CatalogMemberApi.Client>

/** An item's whole record as a create or an edit carries it: a component counted in each. */
const recordOf = ({ sku, name }: { readonly sku: string; readonly name: string }): string => {
  const fields: ItemFields.Encoded = {
    sku,
    name,
    description: null,
    category: "Components",
    uom: "EA",
    unitCost: "2.50",
    quantityOnHand: 4,
    reorderPoint: null,
    stocking: { kind: "Active" },
    lotTracked: false,
    tags: [],
    firstReceivedOn: null,
    dimensions: null,
    vendors: []
  }
  return JSON.stringify(fields)
}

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
          fields: recordOf({ sku: input.sku, name: `Item ${input.sku}` }),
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
    "each member is answered their own organization's items only, and nobody signed in is refused by each query",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ConsistencyTimeout, Scope.Scope> {
      const model = yield* hosted()
      const prairie = yield* answersOf(yield* clientAs({ model, session: sessionAs(ana) }))
      const northline = yield* answersOf(yield* clientAs({ model, session: sessionAs(elena) }))
      const nobody = yield* answersOf(yield* clientAs({ model, session: noSession }))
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
      expect(nobody).toEqual({
        page: { refused: "NotSignedIn" },
        facets: { refused: "NotSignedIn" },
        bySku: { refused: "NotSignedIn" }
      })
    }, Effect.scoped)
  )

  it.effect(
    "a page asked with the receipt of an edit shows the edit",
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
      const server = Context.get(
        yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over))),
        CatalogServerApi.Client
      )
      const member = yield* clientAs({ model, session: sessionAs(ana) })
      const receipt = yield* server.EditItem(
        {
          organizationId: "org_prairie",
          sku: "BLT-0042",
          expect: "confirm-q/2/0",
          fields: recordOf({ sku: "BLT-0042", name: "Steel Bolt, zinc plated" }),
          aisle: "A-12",
          version: "e1"
        },
        { commandId: "e1" }
      )
      const page = yield* member.ItemsPage(firstPage, { atLeast: receipt })
      const bolt = A.findFirst(page.data, (item) => item.sku === "BLT-0042")
      expect(O.map(bolt, (item) => [item.name, item.aisleLabel, item.revision])).toEqual(
        O.some(["Steel Bolt, zinc plated", O.some("A-12"), 2])
      )
    }, Effect.scoped)
  )
})
