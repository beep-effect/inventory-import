/**
 * `ItemRows` rebuilt by a new `version`, on D1: the catalog's model hosted on the memory platform over the real D1
 * stores, an item history recorded under the projection's version, the projection's store emptied (its rows, its
 * copies and its markers, as a migration that changes what a row holds would), and the same model built again on the
 * same platform with the version raised by one, as a deploy would. The run over the whole history leaves the store
 * equal to a fresh build at the new version: the same history recorded into an empty store with that version from the
 * start. The one thing not to break: after a rebuild, no item's row or replaced copy is missing or doubled, and each
 * of its events is marked once.
 *
 * Said plainly: a test, not a proof. What it does not hold: a batch handed twice at one version, which
 * `ItemRowStore.slow.test.ts` holds on D1 and the twin; the rebuild on Durable Objects, which a deploy to a stage does.
 * The markers go with the rows: a marker is keyed by its event's place alone, so a rebuild over a store whose markers
 * were kept writes nothing.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import * as InMemory from "@alchemy.run/domain/InMemory"

import type { D1 } from "@beep/d1/D1"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { CatalogHandled } from "@inventory/catalog-domain/Catalog.model"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as RemoveItem from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
import * as ReplaceItem from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import * as RestoreItem from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { CallAllowanceTaken } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { Invariant } from "@inventory/kernel/Invariant"
import { NoticeRecipientsEmpty } from "@inventory/kernel/NoticeRecipients"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { CatalogStoresD1, catalogLayerOptions } from "@inventory/model-app/CatalogHost"

import { TestDatabase } from "./support/app.ts"

/** Nobody is signed in: the items are sent to their aggregate as a confirm's writer sends them, with its actor. */
const NobodySignedIn = Layer.sync(SessionLookup, () => {
  const verdictOf: SessionLookupShape["verdictOf"] = () =>
    Effect.fail(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
  const memberNow: SessionLookupShape["memberNow"] = () => Effect.succeedNone
  const operatorOf: SessionLookupShape["operatorOf"] = noOperator
  return SessionLookup.of({ verdictOf, memberNow, operatorOf })
})

/** The catalog's projection whose store this test rebuilds, as the model lists it. */
const itemRows = A.findFirst(Catalog.definitions.projections, (projection) => projection.projectionName === "ItemRows")

/**
 * The catalog's handlers with `ItemRows` at its own version raised by `raise`, everything else as the Worker hosts
 * it: the handler and its batch are `ItemRowsLive`'s own, only the version is new.
 */
const handlersRaisedBy = (raise: number) =>
  Layer.effectContext(
    Effect.gen(function* () {
      const handled = yield* Effect.context<CatalogHandled>()
      const projection = yield* itemRows.pipe(Effect.fromOption, Effect.orDie)
      const live = Context.getUnsafe(handled, projection)
      if (!(
        P.hasProperty(live, "options") &&
        P.hasProperty(live.options, "version") &&
        P.isNumber(live.options.version)
      )) {
        return yield* Effect.die(Invariant.make({ message: "ItemRowsLive states no version" }))
      }
      const raised: Context.Context<CatalogHandled> = Context.add(handled, projection, {
        ...live,
        options: { ...live.options, version: live.options.version + raise }
      })
      return raised
    })
  ).pipe(Layer.provide(CatalogHandlers))

/** The catalog hosted on `platform` over the D1 stores, with `ItemRows` raised by `raise`. */
const catalogOn = ({
  platform,
  raise
}: {
  readonly platform: ReturnType<typeof InMemory.make>
  readonly raise: number
}) =>
  Catalog.layer(handlersRaisedBy(raise), catalogLayerOptions).pipe(
    Layer.provide(
      Layer.mergeAll(platform.layer, CatalogStoresD1, CallAllowanceTaken, NobodySignedIn, NoticeRecipientsEmpty)
    ),
    Layer.orDie
  )

const prairie = "org_prairie"
const northline = "org_northline"
const firstImport = ImportId.make("00000000-0000-4000-8000-000000000101")
const secondImport = ImportId.make("00000000-0000-4000-8000-000000000102")
const asFirst = '{"sku":"BLT-0042","name":"Steel Bolt","unitCost":"3"}'
const asSecond = '{"sku":"BLT-0042","name":"Steel Bolt M8","unitCost":"3.25"}'

const editorOf = (organizationId: string) =>
  Actor.make({ organizationId, memberId: `editor-${organizationId}`, name: "Ana", role: "editor", agent: O.none() })

/**
 * The history: two items created by one confirm, one of them replaced by a second and put back by its take-back, the
 * other removed by the first's take-back, and an item of the other organization, so both keys of `ItemRows` hold
 * rows, copies and removals.
 */
const recordHistory = Effect.gen(function* () {
  const items = yield* Item
  const created = ({
    organizationId,
    sku,
    row
  }: {
    readonly organizationId: string
    readonly sku: string
    readonly row: number
  }) =>
    items
      .send(
        CreateItem.Command.make({
          organizationId,
          sku,
          fields: asFirst,
          version: `create-${sku}`,
          importId: firstImport,
          confirm: "first-confirm",
          row,
          part: 0
        })
      )
      .pipe(Effect.provideService(CurrentActor, editorOf(organizationId)), Effect.orDie)
  yield* created({ organizationId: prairie, sku: "BLT-0042", row: 2 })
  yield* created({ organizationId: prairie, sku: "NUT-0007", row: 3 })
  yield* created({ organizationId: northline, sku: "BLT-0042", row: 2 })
  const asPrairie = Effect.provideService(CurrentActor, editorOf(prairie))
  yield* items
    .send(
      ReplaceItem.Command.make({
        organizationId: prairie,
        sku: "BLT-0042",
        expect: "create-BLT-0042",
        fields: asSecond,
        version: "replace-BLT-0042",
        importId: secondImport,
        confirm: "second-confirm"
      })
    )
    .pipe(asPrairie, Effect.orDie)
  yield* items
    .send(
      RestoreItem.Command.make({
        organizationId: prairie,
        sku: "BLT-0042",
        after: "replace-BLT-0042",
        fields: asFirst,
        version: "create-BLT-0042",
        importId: secondImport
      })
    )
    .pipe(asPrairie, Effect.orDie)
  yield* items
    .send(
      RemoveItem.Command.make({
        organizationId: prairie,
        sku: "NUT-0007",
        after: "create-NUT-0007",
        importId: firstImport
      })
    )
    .pipe(asPrairie, Effect.orDie)
})

/** Runs every delivery and backfill job the platform holds, the clock moving on between. */
const settle = (platform: ReturnType<typeof InMemory.make>) =>
  platform.control.drain.pipe(Effect.andThen(TestClock.adjust("1 second")), Effect.repeat({ times: 20 }))

class HeldRow extends S.Opaque<HeldRow, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String,
    item: S.String,
    importId: S.String,
    confirm: S.String,
    sourceRow: S.Int,
    fields: S.String,
    version: S.String
  }).annotate({ description: "An item's row as ItemRows stored it" })
) {}

class HeldCopy extends S.Opaque<HeldCopy, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String,
    item: S.String,
    stream: S.String,
    seq: S.Int,
    fields: S.String,
    version: S.String,
    replacedBy: S.String,
    restored: S.Int
  }).annotate({ description: "A copy a replace put aside, as ItemRows stored it" })
) {}

class HeldMark extends S.Opaque<HeldMark, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, stream: S.String, seq: S.Int }).annotate({
    description: "One event ItemRows marked as written"
  })
) {}

class Held extends S.Opaque<Held, { readonly brand: unique symbol }>()(
  S.Struct({ rows: S.Array(HeldRow), copies: S.Array(HeldCopy), marks: S.Array(HeldMark) }).annotate({
    description: "Everything ItemRows holds in D1, in a fixed order"
  })
) {}

/** Everything `ItemRows` holds in D1, in a fixed order. */
const heldNow = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const rows = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: HeldRow,
    execute: () => sql`SELECT organizationId, item, importId, confirm, sourceRow, fields, version FROM itemRow
      ORDER BY organizationId, item`
  })(undefined)
  const copies = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: HeldCopy,
    execute: () => sql`SELECT organizationId, item, stream, seq, fields, version, replacedBy, restored FROM itemRowCopy
      ORDER BY organizationId, item, stream, seq`
  })(undefined)
  const marks = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: HeldMark,
    execute: () => sql`SELECT organizationId, stream, seq FROM projectionMarker WHERE projection = 'ItemRows'
      ORDER BY organizationId, stream, seq`
  })(undefined)
  return Held.make({ rows, copies, marks })
})

/** The migration of a change to what a row holds: the projection's rows, copies and markers emptied. */
const emptied = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`DELETE FROM itemRowCopy`
  yield* sql`DELETE FROM itemRow`
  yield* sql`DELETE FROM projectionMarker WHERE projection = 'ItemRows'`
})

/** The model built on `platform` with `ItemRows` raised by `raise`, the history recorded when `record`, then settled. */
const hosted = Effect.fn("test.hosted")(function* (input: {
  readonly platform: ReturnType<typeof InMemory.make>
  readonly raise: number
  readonly record: boolean
}): Effect.fn.Return<void, never, D1 | D1Client.D1Client | SqlClient.SqlClient> {
  yield* Effect.scoped(
    Effect.gen(function* () {
      const model = yield* Layer.build(catalogOn(input))
      if (input.record) yield* Effect.provideContext(recordHistory, model)
      yield* settle(input.platform)
    })
  )
})

type Errors = SqlError.SqlError | S.SchemaError

layer(ItemRowStoreD1.pipe(Layer.provideMerge(TestDatabase)))("Activity across a rebuild", (it) => {
  it.effect(
    "keeps a historical random id and reuses the projected id after the markers are cleared",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ItemRowStore | SqlClient.SqlClient
    > {
      const store = yield* ItemRowStore
      const sql = yield* SqlClient.SqlClient
      const item = `${prairie}/BLT-0042`
      const place = (seq: number) => WritePlace.make({ stream: `Item/${item}`, seq })
      const at = DateTime.makeUnsafe("2026-12-19T12:00:00Z")
      const oldId = "9db00eb3-1894-4be7-9097-01434f848005"
      yield* sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        VALUES (${oldId}, ${prairie}, 'mem_dana', 'Dana Whitfield', 'ItemEdited', 'original', '2026-12-18T12:00:00.000Z')`
      const fields =
        '{"sku":"BLT-0042","name":"Steel Bolt, zinc plated","unitCost":"3.10","description":null,"category":"Components","uom":"EA","quantityOnHand":4,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}'
      const writes = [
        ItemRowWrite.cases.Created.make({
          place: place(1),
          at,
          row: ItemRow.make({
            item,
            organizationId: prairie,
            createdBy: "mem_dana",
            importId: firstImport,
            confirm: "first-confirm",
            row: 2,
            part: 0,
            fields: asFirst,
            version: "v1"
          })
        }),
        ItemRowWrite.cases.Edited.make({
          item,
          place: place(2),
          at,
          fields,
          by: "mem_dana",
          version: "old",
          aisle: "",
          audit: O.none()
        }),
        ItemRowWrite.cases.Edited.make({
          item,
          place: place(3),
          at,
          fields,
          by: "mem_dana",
          version: "new",
          aisle: "A",
          audit: O.some(EditAudit.make({ operator: "" }))
        })
      ]
      const lines = sql`SELECT id, detail FROM activity WHERE organizationId = ${prairie} AND action = 'ItemEdited' ORDER BY rowid`
      yield* store.write(writes, prairie)
      const before = yield* lines
      expect(before).toEqual([
        { id: oldId, detail: "original" },
        { id: expect.any(String), detail: "" }
      ])
      yield* emptied
      yield* store.write(writes, prairie)
      const read1 = yield* lines
      expect(read1).toEqual(before)
    })
  )
})

layer(TestDatabase)("ItemRows rebuilt by a new version, on D1", (it) => {
  it.effect(
    "the store emptied and the version raised, the run over the history leaves what a fresh build at that version leaves",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Errors,
      D1 | D1Client.D1Client | SqlClient.SqlClient | Scope.Scope
    > {
      // Built at the version the Worker hosts, the history recorded and written.
      const platform = InMemory.make({ manual: true })
      yield* hosted({ platform, raise: 0, record: true })
      const before = yield* heldNow
      assertTrue(A.isReadonlyArrayNonEmpty(before.copies))

      // The migration empties the store; the next deploy raises the version, on the same platform.
      yield* emptied
      yield* hosted({ platform, raise: 1, record: false })
      const rebuilt = yield* heldNow

      // A fresh build at the raised version: the store empty, a new platform, the same history from the start. Item
      // commands write no other table, so the store emptied is the store of a new database.
      yield* emptied
      yield* hosted({ platform: InMemory.make({ manual: true }), raise: 1, record: true })
      const fresh = yield* heldNow

      expect(rebuilt).toEqual(fresh)
      expect(rebuilt).toEqual(before)
    })
  )
})
