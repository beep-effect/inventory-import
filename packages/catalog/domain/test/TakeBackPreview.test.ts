/**
 * `TakeBackPreview` in process, through the `Session` middleware and an Api of its own, on an isolated model (the
 * `Import` and `Item` aggregates, `ItemRows`, `ImportBatches` and the query: `ImportBatches` is not registered in
 * `Catalog` until its cutover, and the library refuses a model whose query waits for a block it does not hold). Its
 * store is the twin over today's tables in memory, which the import's endpoints write as the screens do today: a file of
 * five rows is staged and confirmed (three items created), and Dana edits one of them on the Items page. Then: the
 * edited item is named under `changed`, `changedCount` is 1, `removable` is one fewer, and the two counts the
 * take-back's command carries add up to `changedCount`. A member of the second organization, and anyone naming an
 * import never staged, is answered `ImportNotFound`. A read passed the staging's receipt answers only once the
 * projections it waits for have handled it. Said plainly: tests of each read, not a proof: the query has no rule the
 * prover reads.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as Domain from "@alchemy.run/domain"
import type { QueryError } from "@alchemy.run/domain/Api"
import * as InMemory from "@alchemy.run/domain/InMemory"
import { vi } from "vitest"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { importBatchesMemory } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ImportNotFound, NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { TakeBackPreviewStoreMemory } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.memory"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import type { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { itemsEndpoints } from "@inventory/catalog-domain/Item/Items.handler"

import { ImportBatches, ImportBatchesLive } from "../src/Draft/ImportBatches.projection.ts"
import { TakeBackPreview, TakeBackPreviewLive } from "../src/Import/TakeBackPreview.query.ts"
import { ItemRows, ItemRowsLive } from "../src/Item/ItemRows.projection.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"
import { as, confirmPress, dana, elena, fiveLines, marcus, stage, tableOf } from "./support.ts"

/** The model `TakeBackPreview` is tested on until `ImportBatches` is registered in `Catalog`. */
class TakeBackPreviewModel extends Domain.Model("TakeBackPreviewModel", {
  aggregates: [Import, Item],
  projections: [ItemRows, ImportBatches],
  queries: [TakeBackPreview]
}) {}

/** The one Api over it: the query alone. */
class TakeBackPreviewApi extends Domain.Api("TakeBackPreviewApi", {
  model: TakeBackPreviewModel,
  commands: [],
  views: [],
  streams: [],
  queries: ["TakeBackPreview"]
}) {}

/** Marcus, who staged and confirmed the file, as the model's session names him. */
const asMarcus = Actor.make({
  organizationId: "org_prairie",
  memberId: marcus.id,
  name: marcus.name,
  role: "editor",
  agent: O.none()
})
/** Elena, an admin of the second organization: a role is no key to another organization's imports. */
const asElena = Actor.make({
  organizationId: elena.organizationId,
  memberId: elena.id,
  name: elena.name,
  role: "admin",
  agent: O.none()
})

const neverStaged = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c71")

/** What a read answered, as plain data: its refusal's tag and words, or what it read. */
const answer = <E>(read: Effect.Effect<TakeBackPreviewRead, E>): Effect.Effect<unknown> =>
  Effect.match(read, {
    onFailure: (refusal) =>
      S.is(ImportNotFound)(refusal) ? { refused: refusal._tag, reason: refusal.reason } : refusal,
    onSuccess: (read) => ({ read })
  })

/** The one answer for an import that is not there for the person asking. */
const notThere = { refused: "ImportNotFound", reason: NoImportThere }

/** The query's client for one session. */
type Client = Context.Service.Shape<typeof TakeBackPreviewApi.Client>

/** The isolated model on a manual memory host, its store the twin over the endpoints' tables. */
type Hosted = {
  readonly twins: Context.Context<Layer.Success<typeof twinsLayer>>
  readonly memory: ReturnType<typeof InMemory.make>
  readonly model: Context.Context<Layer.Success<ReturnType<typeof TakeBackPreviewModel.layer>>>
  readonly clientAs: (who: Actor) => Effect.Effect<Client, never, Scope.Scope>
}

/** Today's stores in memory, as the import's and the item's endpoints write them. */
const twinsLayer = Layer.mergeAll(catalogMemory, SecureRandom.layerWebCrypto)

const hosted = Effect.fnUntraced(function* (): Effect.fn.Return<Hosted, never, Scope.Scope> {
  const twins = yield* Layer.build(twinsLayer)
  const memory = InMemory.make({ manual: true })
  const model = yield* Layer.build(
    TakeBackPreviewModel.layer(Layer.mergeAll(TakeBackPreviewLive, ItemRowsLive, ImportBatchesLive)).pipe(
      Layer.provide(memory.layer),
      Layer.provide(EveryoneStillIn),
      Layer.provide(itemRowsMemory),
      Layer.provide(importBatchesMemory.pipe(Layer.provide(ConfirmPlanStoreMemory))),
      Layer.provide(TakeBackPreviewStoreMemory.pipe(Layer.provide(Layer.succeedContext(twins))))
    )
  ).pipe(Effect.orDie)
  const clientAs = Effect.fnUntraced(function* (who: Actor): Effect.fn.Return<Client, never, Scope.Scope> {
    const over: Layer.Layer<Session | Layer.Success<ReturnType<typeof TakeBackPreviewModel.layer>>> = Layer.merge(
      sessionAs(who),
      Layer.succeedContext(model)
    )
    const client = yield* Layer.build(TakeBackPreviewApi.layerClientInProcess.pipe(Layer.provide(over)))
    return Context.get(client, TakeBackPreviewApi.Client)
  })
  return { twins, memory, model, clientAs }
})

/**
 * Stages the five rows and confirms them through today's endpoints (three items created, two rows not imported), then
 * records the staging on the import's instance, as the server's `StageImport` does, and answers its receipt.
 */
const confirmed = Effect.fnUntraced(function* (
  host: Hosted
): Effect.fn.Return<{ readonly id: ImportId; readonly receipt: Domain.Aggregate.Receipt }, Cause.NoSuchElementError> {
  const imports = yield* importsEndpoints.pipe(Effect.provide(host.twins))
  const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(
    as(marcus),
    Effect.provide(host.twins),
    Effect.orDie
  )
  yield* imports
    .commit({
      params: { id: view.id },
      payload: ConfirmRequest.make(
        { ...confirmPress(), set: {}, clear: [], revision: view.revision, madeOn: {} },
        { disableChecks: true }
      )
    })
    .pipe(as(marcus), Effect.provide(host.twins), Effect.orDie)
  const receipt = yield* Context.get(host.model, Import)
    .import(
      Import.ref(view.id),
      [
        ImportStaged.Event.make({
          organizationId: marcus.organizationId,
          fileName: "five.csv",
          rows: fiveLines.length,
          columns: columnsByHeading,
          by: marcus.id
        })
      ],
      { commandId: "staged", expectedVersion: 0 }
    )
    .pipe(Effect.orDie)
  return { id: view.id, receipt }
})

/** Dana renames the item `sku` on today's Items page: it goes up a revision in today's `item`. */
const editOnItemsPage: {
  (sku: string): (self: Hosted) => Effect.Effect<void, Cause.NoSuchElementError>
  (self: Hosted, sku: string): Effect.Effect<void, Cause.NoSuchElementError>
} = dual(
  2,
  Effect.fnUntraced(function* (self: Hosted, sku: string): Effect.fn.Return<void, Cause.NoSuchElementError> {
    const items = yield* itemsEndpoints.pipe(Effect.provide(self.twins))
    const stored = yield* items.list().pipe(as(dana), Effect.provide(self.twins), Effect.orDie)
    const item = yield* Effect.fromOption(A.findFirst(stored, (one) => one.sku === sku))
    const edit = ItemEdit.make({
      revision: item.revision,
      name: `${item.name}, edited`,
      description: item.description,
      category: item.category,
      uom: item.uom,
      unitCost: item.unitCost,
      quantityOnHand: item.quantityOnHand,
      reorderPoint: item.reorderPoint,
      stocking: item.stocking,
      lotTracked: item.lotTracked,
      firstReceivedOn: item.firstReceivedOn
    })
    yield* items
      .edit({ params: { id: item.id }, payload: edit })
      .pipe(as(dana), Effect.provide(self.twins), Effect.orDie)
  })
)

describe("TakeBackPreview on an isolated model, over today's tables in memory", () => {
  it.effect(
    "after one imported item's edit, it names that item, counts it once, and removable is one fewer",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | QueryError<typeof TakeBackPreview>,
      Scope.Scope
    > {
      const host = yield* hosted()
      const { id, receipt } = yield* confirmed(host)
      yield* host.memory.control.drain
      const client = yield* host.clientAs(asMarcus)
      const before = yield* client.TakeBackPreview({ importId: id }, { atLeast: receipt })
      expect([before.removable, before.restorable, before.changedCount, before.keptCount]).toEqual([3, 0, 0, 0])
      yield* editOnItemsPage(host, "AAA-0001")
      const after = yield* client.TakeBackPreview({ importId: id }, { atLeast: receipt })
      expect([after.removable, after.changedCount]).toEqual([before.removable - 1, 1])
      expect(A.map(after.changed, (item) => [item.sku, item.name])).toEqual([["AAA-0001", "Oak Crate, edited"]])
      // The two counts the take-back's command carries, `kept` and `keptReplaced`, split `changedCount`.
      expect([after.changedCreatedCount, after.changedReplacedCount]).toEqual([1, 0])
      expect(after.changedCreatedCount + after.changedReplacedCount).toBe(after.changedCount)
      expect([after.kept, after.keptCount]).toEqual([[], 0])
    }, Effect.scoped)
  )

  it.effect(
    "a member of the second organization, and anyone naming an import never staged, is answered not found",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted()
      const { id, receipt } = yield* confirmed(host)
      yield* host.memory.control.drain
      const elenas = yield* host.clientAs(asElena)
      const marcuss = yield* host.clientAs(asMarcus)
      const theirs = yield* answer(elenas.TakeBackPreview({ importId: id }, { atLeast: receipt }))
      expect(theirs).toEqual(notThere)
      const nobodys = yield* answer(marcuss.TakeBackPreview({ importId: neverStaged }))
      expect(nobodys).toEqual(notThere)
    }, Effect.scoped)
  )

  it.effect(
    "a read passed the staging's receipt answers only once the projections it waits for have handled it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted()
      const { id, receipt } = yield* confirmed(host)
      const client = yield* host.clientAs(asMarcus)
      // The library polls a wait on Effect's default clock, outside the test's TestClock: its timers are faked here.
      const outcome = yield* Effect.acquireUseRelease(
        Effect.sync(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })),
        Effect.fnUntraced(function* (): Effect.fn.Return<{ readonly early: boolean; readonly done: unknown }> {
          const answered = yield* Ref.make(false)
          const read = yield* answer(client.TakeBackPreview({ importId: id }, { atLeast: receipt })).pipe(
            Effect.tap(() => Ref.set(answered, true)),
            Effect.forkChild({ startImmediately: true })
          )
          // `ImportBatches` has not handled the staging: the manual host delivers nothing until it is drained.
          yield* Effect.promise(() => vi.advanceTimersByTimeAsync(1000))
          const early = yield* Ref.get(answered)
          yield* host.memory.control.drain
          yield* Effect.promise(() => vi.advanceTimersByTimeAsync(1000))
          const done = yield* Fiber.join(read)
          return { early, done }
        }),
        () =>
          Effect.sync(() => {
            vi.useRealTimers()
          })
      )
      expect(outcome.early).toBe(false)
      expect(outcome.done).toMatchObject({ read: { removable: 3, changedCount: 0 } })
    }, Effect.scoped)
  )
})
