/**
 * A press prepares the plan from the memory host's projected draft, and the server Api decides the command.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"
import * as TestClock from "effect/testing/TestClock"

import * as InMemory from "@alchemy.run/domain/InMemory"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { CatalogApi } from "@inventory/catalog-domain/Catalog.api"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { prepareConfirm, pressPicture, reviewedImport } from "@inventory/catalog-domain/Confirm/ConfirmPress.rules"
import { ConfirmStillSaving } from "@inventory/catalog-domain/Confirm/ConfirmStillSaving.rejection"
import { anotherStillWrites } from "@inventory/catalog-domain/Confirm/StillWriting.rules"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { StagedReplacement } from "@inventory/catalog-domain/Confirm/values/StagedReplacement.value"
import { DraftRowsMemory, comparedWith, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftRead } from "@inventory/catalog-domain/Draft/values/DraftRead.value"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import type { ReviewedImport } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { notThere } from "@inventory/catalog-domain/Import/ImportReader.rules"
import { NotWhatWasShown } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import { ItemsStillBeingWritten } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { withVersions } from "@inventory/catalog-domain/Item/VersionedItems.memory"
import { CreatedOn } from "@inventory/catalog-domain/Item/values/CreatedOn.value"
import type { ItemRowsState } from "@inventory/catalog-domain/Item/values/ItemRowsState.value"
import { tableForReview } from "@inventory/catalog-domain/Review/ReviewTable.rules"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { DraftRowsInput } from "../src/Draft/DraftRows.projection.ts"
import { DraftRows, DraftRowsLive } from "../src/Draft/DraftRows.projection.ts"
import { itemKeyOf } from "../src/Item/ItemText.schema.ts"
import { confirmStock, confirmTable, reviewForConfirm, stockWithCrate, unstocked } from "./confirmFixture.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"
import { stagedTableOf } from "./support.ts"

const importId = ImportId.make("00000000-0000-4000-8000-000000000016")
const commandId = ConfirmId.make("00000000-0000-4000-8000-000000000017")
const earlierImport = ImportId.make("00000000-0000-4000-8000-000000000019")
const laterImport = ImportId.make("00000000-0000-4000-8000-000000000020")
const laterCommand = ConfirmId.make("00000000-0000-4000-8000-000000000021")
const boltId = ItemId.make("00000000-0000-4000-8000-000000000003")
const ana = Actor.make({ organizationId: "org_prairie", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
const isGroupRows = (input: DraftRowsInput) => GroupDecided.Event.is(input.event)

type Hosted = {
  readonly drafts: DraftStoreShape
  readonly plans: Context.Service.Shape<typeof ConfirmPlanStore>
  readonly itemRows: ItemRowStoreShape
  readonly items: Context.Service.Shape<typeof CatalogApi.Client>
  /** Sends a command of the item and waits until `ItemRows` has written its events, then answers what the rows hold. */
  readonly itemSent: <A, E>(send: Effect.Effect<A, E>) => Effect.Effect<ItemRowsState, E>
  readonly member: Context.Service.Shape<typeof CatalogMemberApi.Client>
  readonly server: Context.Service.Shape<typeof CatalogServerApi.Client>
  readonly readLastChange: Effect.Effect<number>
  readonly readState: (importId: ImportId) => Effect.Effect<O.Option<ImportState.State>>
  readonly drain: Effect.Effect<void>
  readonly releaseGroup: Effect.Effect<void>
  readonly commits: () => number
}

/** A manual memory host. A test may pause group projection or the item writer's read of the accepted plan. */
const hosted = Effect.fnUntraced(function* ({
  holdGroup,
  beforeWriting
}: {
  readonly holdGroup: boolean
  readonly beforeWriting: Effect.Effect<void>
}): Effect.fn.Return<Hosted, S.SchemaError, Scope.Scope> {
  const memory = InMemory.make({ manual: true })
  const store = yield* Layer.build(draftRowsMemory)
  const plans = yield* importResultsMemory.pipe(Layer.provideMerge(ConfirmPlanStoreMemory), Layer.build)
  const rows = yield* HeldItemsMemory.pipe(Layer.provideMerge(itemRowsMemory), Layer.build)
  const drafts = Context.get(store, DraftStore)
  const draftStoreLayer = Layer.sync(DraftStore, () => {
    const organizationOf: DraftStoreShape["organizationOf"] = drafts.organizationOf
    const mySteps: DraftStoreShape["mySteps"] = drafts.mySteps
    const undoLevel: DraftStoreShape["undoLevel"] = drafts.undoLevel
    const facts: DraftStoreShape["facts"] = drafts.facts
    const compared: DraftStoreShape["compared"] = drafts.compared
    const comparedInFull: DraftStoreShape["comparedInFull"] = drafts.comparedInFull
    const itemsNamed: DraftStoreShape["itemsNamed"] = drafts.itemsNamed
    const read: DraftStoreShape["read"] = drafts.read
    const unwritten: DraftStoreShape["unwritten"] = drafts.unwritten
    const write: DraftStoreShape["write"] = drafts.write
    const dropExpiredUpload: DraftStoreShape["dropExpiredUpload"] = drafts.dropExpiredUpload
    return DraftStore.of({
      organizationOf,
      mySteps,
      undoLevel,
      facts,
      compared,
      comparedInFull,
      itemsNamed,
      read,
      unwritten,
      write,
      dropExpiredUpload
    })
  })
  const held = yield* Ref.make<ReadonlyArray<Effect.Effect<void>>>([])
  const projection = DraftRows.toLayer(
    Effect.gen(function* () {
      const real = yield* DraftRows
      const rewrite = yield* Effect.fromOption(O.fromUndefinedOr(real.rewrite)).pipe(Effect.orDie)
      const write = Effect.fn("Test.deliverDraft")(function* (
        batch: ReadonlyArray<DraftRowsInput>
      ): Effect.fn.Return<void, never, RuntimeContext> {
        const ordinary = A.filter(batch, (input) => !isGroupRows(input))
        const group = A.filter(batch, isGroupRows)
        if (A.isReadonlyArrayNonEmpty(group)) {
          const runtime = yield* Effect.context<RuntimeContext>()
          const release = real.handle(group).pipe(Effect.provideContext(runtime))
          yield* Ref.update(held, A.append(release))
        }
        yield* real.handle(ordinary)
      })
      return { write, rewrite }
    }),
    { version: 1 }
  ).pipe(Layer.provide(DraftRowsLive))
  const handlers = holdGroup ? Layer.merge(CatalogHandlers, projection) : CatalogHandlers
  const state = Context.get(store, DraftRowsMemory).ref
  yield* Ref.update(state, (state) =>
    Struct.assign(state, {
      compared: HashMap.set(state.compared, importId, {
        table: confirmTable,
        storedItems: A.map(confirmStock, fieldsOf),
        createdIds: [],
        suggestions: []
      }),
      // The same items whole, with their ids and revisions: what the review's read makes its press's digest from.
      stored: A.appendAll(
        state.stored,
        A.map(confirmStock, (item) => ({ importId, item }))
      )
    })
  )
  // The server prepares and replays against the original store below. Only the model waits to read it.
  const storedPlans = Context.get(plans, ConfirmPlanStore)
  const modelPlans = Context.add(
    plans,
    ConfirmPlanStore,
    ConfirmPlanStore.of({
      stage: storedPlans.stage,
      get: Effect.fn("ConfirmPlanStore.get")((key) => beforeWriting.pipe(Effect.andThen(storedPlans.get(key)))),
      unwritten: storedPlans.unwritten,
      waiting: storedPlans.waiting,
      expired: storedPlans.expired,
      keepAccepted: storedPlans.keepAccepted,
      removeExpired: storedPlans.removeExpired
    })
  )
  const model = yield* Layer.build(
    Catalog.layer(handlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(EveryoneStillIn),
      Layer.provide(Layer.succeedContext(rows)),
      Layer.provide(Layer.succeedContext(modelPlans)),
      Layer.provide(draftStoreLayer)
    )
  )
  const over = Layer.merge(sessionAs(ana), Layer.succeedContext(model))
  const memberContext = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
  const serverContext = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
  const member = Context.get(memberContext, CatalogMemberApi.Client)
  const server = Context.get(serverContext, CatalogServerApi.Client)
  const itemContext = yield* Layer.build(CatalogApi.layerClientInProcess.pipe(Layer.provide(over)))
  const itemSent = Effect.fn("Test.itemSent")(function* <A, E>(
    send: Effect.Effect<A, E>
  ): Effect.fn.Return<ItemRowsState, E> {
    yield* send
    yield* memory.control.drain
    return yield* Ref.get(Context.get(rows, ItemRowsMemory).ref)
  })
  const imports = Context.get(model, Import)
  const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf(unstocked.mapping))
  yield* server.BeginUpload({ uploadId: importId, rows: 4, pieces: 1 }).pipe(Effect.orDie)
  yield* server.StageImport({ importId, fileName: confirmTable.fileName, rows: 4, columns }).pipe(Effect.orDie)
  yield* memory.control.drain
  yield* member
    .DecideRow({
      importId,
      row: RowId.make("row-3"),
      step: "replace-bolt",
      sawGroup: 0,
      covered: false,
      asItReads: false,
      opening: 0,
      saw: 0,
      sawUndone: 0,
      flags: '{"stored":"replace"}',
      madeOn: 0,
      label: "Replace the stored bolt",
      redoes: O.none(),
      notice: ""
    })
    .pipe(Effect.orDie)
  yield* memory.control.drain
  return {
    drafts,
    plans: storedPlans,
    itemRows: Context.get(rows, ItemRowStore),
    items: Context.get(itemContext, CatalogApi.Client),
    itemSent,
    member,
    server,
    readLastChange: Effect.map(imports.get(Import.ref(importId)), (state) =>
      ImportState.guards.Open(state) ? state.changes : 0
    ),
    readState: (id) => Effect.asSome(imports.get(Import.ref(id))),
    drain: memory.control.drain,
    releaseGroup: held.pipe(
      Ref.getAndSet<ReadonlyArray<Effect.Effect<void>>>([]),
      Effect.flatMap((waiting) => Effect.forEach(waiting, (deliver) => deliver, { concurrency: 1, discard: true }))
    ),
    commits: () => memory.control.commits.length
  }
})

/** The items under the SKU keys asked. */
const itemsUnder: {
  (keys: ReadonlyArray<string>): (items: ReadonlyArray<StoredItem>) => ReadonlyArray<StoredItem>
  (items: ReadonlyArray<StoredItem>, keys: ReadonlyArray<string>): ReadonlyArray<StoredItem>
} = dual(2, (items: ReadonlyArray<StoredItem>, keys: ReadonlyArray<string>) =>
  A.filter(items, (item) => A.contains(keys, skuKey(item)))
)

const press = (host: Hosted) => ({
  organizationId: "org_prairie",
  importId,
  commandId,
  seen: 1,
  shown: "screen digest",
  readLastChange: host.readLastChange,
  // As the server's reader does, it answers only the items under the keys it is asked for.
  readStoredItems: (keys: ReadonlyArray<string>) =>
    withVersions({ organizationId: "org_prairie", items: itemsUnder(confirmStock, keys) }).pipe(
      Effect.provideService(ItemRowStore, host.itemRows)
    ),
  // No other import is writing the bolt this press replaces.
  readWriting: () => Effect.succeed(false),
  readAuthor: (memberId: string) => Effect.succeedSome(`Member ${memberId}`),
  timeout: "50 millis" as const
})

type PrepareInput = Parameters<typeof prepareConfirm<never, never>>[0]
type PrepareEffect = ReturnType<typeof prepareConfirm<never, never>>
type Prepared = Effect.Effect<Effect.Success<PrepareEffect>["command"], Effect.Error<PrepareEffect>>

const prepare: {
  (host: Hosted): (input: PrepareInput) => Prepared
  (input: PrepareInput, host: Hosted): Prepared
} = dual(2, (input: PrepareInput, host: Hosted): Prepared =>
  prepareConfirm(input).pipe(
    // The comparison is the first of a press's two reads of the stored items.
    Effect.provideService(
      DraftStore,
      Struct.assign(host.drafts, {
        ...comparedWith({ drafts: host.drafts, read: ({ keys }) => input.readStoredItems(keys) })
      })
    ),
    Effect.provideService(ConfirmPlanStore, host.plans),
    Effect.map(({ command }) => command)
  )
)

type PrepareFailure = S.SchemaError | Effect.Error<Prepared>
type ConfirmEffect = ReturnType<Hosted["server"]["ConfirmImport"]>
type SnapshotFailure = Effect.Error<ReturnType<Hosted["member"]["ImportStatus"]["snapshot"]>>
type HistoryFailure = Effect.Error<ReturnType<Hosted["member"]["ImportStatus"]["list"]>>
type GroupFailure = Effect.Error<ReturnType<Hosted["member"]["DecideGroup"]>>
type ReviewFailure = Effect.Error<ReturnType<Hosted["member"]["ImportReview"]>>
type NoPlan = Cause.NoSuchElementError
type ItemCreate = ReturnType<Hosted["items"]["CreateItem"]>
type ItemReplace = ReturnType<Hosted["items"]["ReplaceItem"]>

/** A host whose item writer waits at `release`, and says through `started` that it is there. */
const heldWriting = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly host: Hosted
    readonly started: Deferred.Deferred<void>
    readonly release: Deferred.Deferred<void>
  },
  S.SchemaError,
  Scope.Scope
> {
  const started = yield* Deferred.make<void>()
  const release = yield* Deferred.make<void>()
  const host = yield* hosted({
    holdGroup: false,
    beforeWriting: Deferred.succeed(started, undefined).pipe(Effect.andThen(Deferred.await(release)))
  })
  return { host, started, release }
})

/** The digest of what the screen shows of the file against the stored bolt and nut. */
const shownDigest = digestOf(
  confirmPicture({
    rows: reviewForConfirm({ storedItems: confirmStock, out: false }).rows,
    storedItems: confirmStock
  })
)

/** The model's instance of one SKU of ana's organization. */
const keyOf = (sku: string) => itemKeyOf({ organizationId: ana.organizationId, sku: skuKey({ sku }) })

/** The bolt as an earlier import created it, at version v1. */
const boltCreated = (host: Hosted) =>
  host.items.CreateItem({
    organizationId: ana.organizationId,
    sku: skuKey({ sku: "AAA-0002" }),
    fields: "{}",
    version: "v1",
    importId: earlierImport,
    confirm: "confirm-0",
    row: 3,
    part: 0,
    aisle: "",
    createdOn: CreatedOn.cases.AtCommit.make({})
  })

/** An edit of the bolt at v1, which leaves it at v2. */
const boltEdited = (host: Hosted) =>
  host.items.ReplaceItem({
    organizationId: ana.organizationId,
    sku: skuKey({ sku: "AAA-0002" }),
    expect: "v1",
    fields: '{"name":"Edited since"}',
    version: "v2",
    importId: earlierImport,
    confirm: "confirm-edit"
  })

/**
 * The import once its items are written. A manual drain can finish while the saga waits for ItemRows: this advances the
 * same test clock as CreateItems.test.ts and delivers the follow-up through the platform before reading the result. The
 * confirm receipt alone only fences the earlier ImportConfirmed event.
 */
const itemsWritten = (input: { readonly host: Hosted; readonly receipt: Effect.Success<ConfirmEffect> }) =>
  input.host.drain.pipe(
    Effect.andThen(TestClock.adjust("100 millis")),
    Effect.andThen(input.host.member.ImportStatus.snapshot(importId, { atLeast: input.receipt })),
    Effect.repeat({ until: ({ state }) => ImportState.guards.Imported(state) && state.writtenAt === 2, times: 5 })
  )

type Asked = Omit<Parameters<typeof anotherStillWrites<never, never>>[0], "readState">

/** Whether an import other than the asking one still writes one of the items. */
const stillWrites = (input: Asked & { readonly host: Hosted }) =>
  anotherStillWrites({
    importId: input.importId,
    organizationId: input.organizationId,
    items: input.items,
    readState: input.host.readState
  }).pipe(Effect.provideService(ConfirmPlanStore, input.host.plans))

/**
 * A second import, open while the first is confirmed and written: its press, and the host it reads its draft from. It
 * holds `table` with `decisions`, over the rest of the first import's draft as the store answered it before that
 * confirm. Its press asks what the server asks: whether the first import still writes one of the items it names.
 */
const secondImport = Effect.fnUntraced(function* (input: {
  readonly host: Hosted
  readonly decisions: DraftRead["decisions"]
  readonly table: typeof confirmTable
}): Effect.fn.Return<{ readonly open: Hosted; readonly second: PrepareInput }, StorageUnavailable> {
  const { host, decisions, table } = input
  const written = yield* host.drafts.read(importId)
  const facts = yield* host.drafts.facts(importId)
  const full = yield* host.drafts.comparedInFull({ importId })
  const read = DraftRead.make(Struct.assign(written, { decisions }))
  const matchings = A.map(A.filter(facts, DraftFact.guards.Matched), (fact) => fact.columns)
  const keys = [...A.map(full.storedItems, skuKey), ...full.takenKeys]
  const against = Struct.assign(full, { table: O.some(tableForReview({ table, matchings, keys })) })
  return {
    open: {
      ...host,
      drafts: {
        ...host.drafts,
        read: () => Effect.succeed(read),
        facts: () => Effect.succeed(facts),
        compared: () => Effect.succeed(against),
        comparedInFull: () => Effect.succeed(Struct.assign(full, { table: O.some(table) }))
      }
    },
    second: {
      ...press(host),
      importId: laterImport,
      commandId: laterCommand,
      readLastChange: Effect.succeed(1),
      readWriting: (items) => stillWrites({ host, importId: laterImport, organizationId: ana.organizationId, items })
    }
  }
})

/** The plan staged for the second import's press, if any. */
const secondStaged = (host: Hosted) =>
  Effect.map(
    host.plans.get({ organizationId: ana.organizationId, commandId: laterCommand }),
    O.map(({ plan }) => plan)
  )

/** Expects the press to be refused as still being written, with nothing staged under its id. */
const refusedUnstaged = Effect.fnUntraced(function* (input: {
  readonly host: Hosted
  readonly pressed: PrepareInput
}): Effect.fn.Return<void, Effect.Success<Prepared> | StorageUnavailable> {
  const { host, pressed } = input
  const refused = yield* prepare(pressed, host).pipe(Effect.flip)
  expect(refused).toEqual(ItemsStillBeingWritten.make({}))
  const unstaged = yield* host.plans.get({
    organizationId: pressed.organizationId,
    commandId: pressed.commandId
  })
  expect(unstaged).toEqual(O.none())
})

/** What the press reads of the stored items, with a person's edit of the bolt landing right after read number `read`. */
const editedAfterRead = Effect.fnUntraced(function* ({
  host,
  read
}: {
  readonly host: Hosted
  readonly read: number
}): Effect.fn.Return<Pick<PrepareInput, "readStoredItems">> {
  const edit = host.itemSent(boltEdited(host)).pipe(Effect.orDie)
  const reads = yield* Ref.make(0)
  const readStoredItems = (keys: ReadonlyArray<string>) =>
    reads.pipe(
      Ref.getAndUpdate(Num.increment),
      Effect.flatMap((before) =>
        before === read ? press(host).readStoredItems(keys).pipe(Effect.tap(edit)) : press(host).readStoredItems(keys)
      )
    )
  return { readStoredItems }
})

/** Ana's group choice that leaves the crate and the bolt out, made on the review as `hosted` leaves it. */
const leaveOutTwo = {
  importId,
  step: "leave-out-two",
  opening: 0,
  seen: 1,
  madeOn: 0,
  patch: '[{"kind":"leaveOut"}]',
  rows: '[["row-2","row-3"]]',
  count: 2,
  label: "2 rows",
  redoes: O.none(),
  notice: ""
}

/** Each row a person left out, with the name the plan keeps of them. */
const leftOutNames = (plan: ConfirmPlan) =>
  A.filterMap(
    plan.rows,
    Filter.fromPredicateOption((row) =>
      PlannedRow.guards.NotImported(row) && DecidedBy.guards.Person(row.decidedBy)
        ? O.some(Tuple.make(row.rowNumber, row.decidedBy.name))
        : O.none()
    )
  )

/** Each planned row as its SKU and what happens to it. */
const outcomesOf = A.map((row: PlannedRow) => [row.sku, row.status] as const)

/** What the import's view is made from: the server's own review of it, with the stored items as `read` answers them. */
const reviewedWith = (input: {
  readonly host: Hosted
  readonly importId: ImportId
  readonly read: PrepareInput["readStoredItems"]
}) =>
  reviewedImport({ importId: input.importId }).pipe(
    Effect.provideService(
      DraftStore,
      Struct.assign(input.host.drafts, {
        ...comparedWith({ drafts: input.host.drafts, read: ({ keys }) => input.read(keys) })
      })
    )
  )

describe("the review an import's view is made from", () => {
  it.effect(
    "names the press of the item it compared with when another import replaces that item meanwhile, and it is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Error<ConfirmEffect> | Effect.Success<ConfirmEffect>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const replaced = A.map(confirmStock, (item) =>
        item.id === boltId ? StoredItem.make(Struct.assign(item, { revision: item.revision + 1 })) : item
      )
      const reads = yield* Ref.make(0)
      // The bolt is replaced right after the first read of the stored items: every later read answers it as it is then.
      const read: PrepareInput["readStoredItems"] = (keys) =>
        reads.pipe(
          Ref.getAndUpdate(Num.increment),
          Effect.flatMap((before) =>
            before === 0
              ? press(host).readStoredItems(keys)
              : withVersions({ organizationId: ana.organizationId, items: itemsUnder(replaced, keys) }).pipe(
                  Effect.provideService(ItemRowStore, host.itemRows)
                )
          )
        )
      const reviewed = yield* reviewedWith({ host, importId, read })
      const picture = yield* pressPicture(reviewed)
      const shown = yield* shownDigest
      expect(picture).toEqual(PressPicture.make({ seen: 1, shown }))
      const before = host.commits()
      const command = yield* prepare({ ...press(host), readStoredItems: read, seen: 1, shown: picture.shown }, host)
      const refused = yield* Effect.flip(host.server.ConfirmImport(command, { commandId }))
      expect(refused).toEqual(NotWhatWasShown.make({}))
      expect(host.commits()).toBe(before)
    }, Effect.scoped)
  )

  it.effect(
    "fails for an import the store holds no file of, never a review of no rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ReviewedImport, Scope.Scope> {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const read = press(host).readStoredItems
      const refused = yield* Effect.flip(reviewedWith({ host, importId: laterImport, read }))
      expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))
    }, Effect.scoped)
  )
})

describe("preparing a confirm press on the memory host", () => {
  it.effect(
    "the server accepts the prepared command with the review's four counts and replays its receipt",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Error<ConfirmEffect> | HistoryFailure | SnapshotFailure | NoPlan,
      Scope.Scope
    > {
      const { host, started, release } = yield* heldWriting()
      const current = reviewForConfirm({ storedItems: confirmStock, out: false })
      const shown = yield* digestOf(confirmPicture({ rows: current.rows, storedItems: confirmStock }))
      const command = yield* prepare({ ...press(host), shown }, host)
      const { counts } = current
      const confirmed = {
        change: 2,
        plan: commandId,
        created: counts.ready - counts.updates,
        updated: counts.updates,
        already: counts.already,
        notImported: counts.out + counts.needs,
        by: ana.memberId
      }
      expect([confirmed.created, confirmed.updated, confirmed.already, confirmed.notImported]).toEqual([1, 1, 1, 1])
      expect(command.planAt).toBe(1)
      const saved = yield* Effect.flatMap(
        host.plans.get({ organizationId: "org_prairie", commandId }),
        Effect.fromOption
      )
      expect(saved.replacements).toEqual([
        StagedReplacement.make({
          row: RowId.make("row-3"),
          itemId: boltId,
          revision: 1,
          version: O.none()
        })
      ])
      const before = host.commits()
      const receipt = yield* host.server.ConfirmImport(command, { commandId })
      const replay = yield* prepare({ ...press(host), shown }, host)
      expect(replay).toEqual(command)
      const repeated = yield* host.server.ConfirmImport(replay, { commandId })
      expect(repeated).toEqual(receipt)
      expect(host.commits()).toBe(before + 1)
      const writing = yield* Effect.forkScoped(host.drain)
      yield* Deferred.await(started)
      const during = yield* host.member.ImportStatus.snapshot(importId, { atLeast: receipt }).pipe(
        Effect.ensuring(Deferred.succeed(release, undefined))
      )
      expect(during.state).toMatchObject({ status: "Imported", confirmedAt: 2, writtenAt: 0 })
      yield* Fiber.join(writing)
      const settled = yield* itemsWritten({ host, receipt })
      // The bolt predates the model, so its planned replacement has no version. The writer skips it.
      expect(settled.state).toMatchObject({
        status: "Imported",
        confirmedAt: 2,
        writtenAt: 2,
        created: 1,
        updated: 0,
        already: 1,
        notImported: 2
      })
      const history = yield* host.member.ImportStatus.list(importId)
      const writes = A.filter(history.entries, (entry) => ItemsWritten.Event.is(entry.event))
      expect(A.map(writes, (entry) => entry.event)).toMatchObject([
        { plan: commandId, created: 1, updated: 0, skipped: [{ row: "row-3", why: "ChangedSince" }] }
      ])
      expect(
        A.map(
          A.filter(history.entries, (entry) => ImportConfirmed.Event.is(entry.event)),
          (entry) => entry.event
        )
      ).toEqual([ImportConfirmed.Event.make(confirmed)])
    }, Effect.scoped)
  )

  it.effect(
    "the review's read names the press a confirm is accepted with: its last change and the plan's own digest",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | ReviewFailure | Effect.Error<ConfirmEffect>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const read = yield* host.member.ImportReview({ importId })
      // The digest a screen would have made of the same rows, by the plan's own functions.
      const current = reviewForConfirm({ storedItems: confirmStock, out: false })
      const shown = yield* digestOf(confirmPicture({ rows: current.rows, storedItems: confirmStock }))
      expect(read.press).toEqual(PressPicture.make({ seen: 1, shown }))
      expect(read.press.seen).toBe(read.place.change)
      // Sent back as read, with nothing worked out by the sender: the plan's digest is the one the read named.
      const command = yield* prepare({ ...press(host), seen: read.press.seen, shown: read.press.shown }, host)
      expect(command.plan).toBe(read.press.shown)
      const before = host.commits()
      yield* host.server.ConfirmImport(command, { commandId })
      expect(host.commits()).toBe(before + 1)
    }, Effect.scoped)
  )

  it.effect(
    "a press read before a later act is refused as moved on, and the press read after it is accepted",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | ReviewFailure | GroupFailure | Effect.Error<ConfirmEffect> | Effect.Success<ConfirmEffect>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const behind = yield* host.member.ImportReview({ importId })
      yield* host.member.DecideGroup(leaveOutTwo)
      yield* host.drain
      const now = yield* host.member.ImportReview({ importId })
      expect([behind.press.seen, now.press.seen]).toEqual([1, 2])
      // Two rows left out since: what a confirm would do changed, and so did the digest that names it.
      expect(now.press.shown).not.toBe(behind.press.shown)
      const before = host.commits()
      const stale = yield* prepare({ ...press(host), seen: behind.press.seen, shown: behind.press.shown }, host)
      const refused = yield* Effect.flip(host.server.ConfirmImport(stale, { commandId }))
      expect(refused).toEqual(ReviewMovedOn.make({ last: 2 }))
      expect(host.commits()).toBe(before)
      const otherId = ConfirmId.make("00000000-0000-4000-8000-000000000018")
      const current = yield* prepare(
        { ...press(host), commandId: otherId, seen: now.press.seen, shown: now.press.shown },
        host
      )
      expect(current.plan).toBe(now.press.shown)
      yield* host.server.ConfirmImport(current, { commandId: otherId })
      expect(host.commits()).toBe(before + 1)
    }, Effect.scoped)
  )

  it.effect(
    "a replacement stages the Item aggregate's version as it was then, and a later replace does not move it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | NoPlan | Effect.Error<ItemCreate> | Effect.Error<ItemReplace>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const instance = keyOf("AAA-0002")
      const created = yield* host.itemSent(boltCreated(host))
      expect(O.map(HashMap.get(created.rows, instance), (row) => row.version)).toEqual(O.some("v1"))
      const current = reviewForConfirm({ storedItems: confirmStock, out: false })
      const shown = yield* digestOf(confirmPicture({ rows: current.rows, storedItems: confirmStock }))
      const command = yield* prepare({ ...press(host), shown }, host)
      // The version is not in the digest: the plan is the picture the screen was shown, item held or not.
      expect(command.plan).toBe(shown)
      const staged = StagedReplacement.make({
        row: RowId.make("row-3"),
        itemId: boltId,
        revision: 1,
        version: O.some("v1")
      })
      const saved = yield* Effect.flatMap(
        host.plans.get({ organizationId: ana.organizationId, commandId }),
        Effect.fromOption
      )
      expect(saved.replacements).toEqual([staged])
      const replaced = yield* host.itemSent(boltEdited(host))
      expect(O.map(HashMap.get(replaced.rows, instance), (row) => row.version)).toEqual(O.some("v2"))
      const replay = yield* prepare({ ...press(host), shown }, host)
      expect(replay).toEqual(command)
      const after = yield* Effect.flatMap(
        host.plans.get({ organizationId: ana.organizationId, commandId }),
        Effect.fromOption
      )
      expect(after.replacements).toEqual([staged])
    }, Effect.scoped)
  )

  it.effect(
    "a replacement of an item an earlier import is still writing is refused, and staged on its version once written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | NoPlan | Effect.Error<ConfirmEffect> | Effect.Error<ItemCreate> | Effect.Success<Prepared>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      // Every item the press writes is asked about: the crate it creates and the bolt it replaces.
      const writes = [keyOf("AAA-0001"), keyOf("AAA-0002")]
      const current = reviewForConfirm({ storedItems: confirmStock, out: false })
      const shown = yield* digestOf(confirmPicture({ rows: current.rows, storedItems: confirmStock }))
      // The earlier import that stored the bolt is still writing it: `ItemRows` holds no row of it yet.
      const asked = yield* Ref.make<ReadonlyArray<ReadonlyArray<string>>>([])
      const writing = (items: ReadonlyArray<string>) => asked.pipe(Ref.update(A.append(items)), Effect.as(true))
      const refused = yield* prepare({ ...press(host), shown, readWriting: writing }, host).pipe(Effect.flip)
      expect(refused).toEqual(ItemsStillBeingWritten.make({}))
      const askedAbout = yield* Ref.get(asked)
      expect(askedAbout).toEqual([writes])
      const unstaged = yield* host.plans.get({ organizationId: ana.organizationId, commandId })
      expect(unstaged).toEqual(O.none())
      // The earlier import's create lands: the press is staged on the version it gave, and the model takes it.
      yield* host.itemSent(boltCreated(host))
      const written = (items: ReadonlyArray<string>) => asked.pipe(Ref.update(A.append(items)), Effect.as(false))
      const command = yield* prepare({ ...press(host), shown, readWriting: written }, host)
      // Asked again, though the model holds a row of the bolt now: an import can still be replacing it.
      const askedAgain = yield* Ref.get(asked)
      expect(askedAgain).toEqual([writes, writes])
      const saved = yield* Effect.flatMap(
        host.plans.get({ organizationId: ana.organizationId, commandId }),
        Effect.fromOption
      )
      expect(saved.replacements).toEqual([
        StagedReplacement.make({ row: RowId.make("row-3"), itemId: boltId, revision: 1, version: O.some("v1") })
      ])
      // Refused, it would fail this test.
      yield* host.server.ConfirmImport(command, { commandId })
    }, Effect.scoped)
  )

  it.effect(
    "an edit landing after the items are compared is kept: the press stages the version it compared with",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | NoPlan | Effect.Error<ConfirmEffect> | Effect.Error<ItemCreate> | SnapshotFailure,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      yield* host.itemSent(boltCreated(host))
      const shown = yield* shownDigest
      // The edit lands once the press has read the items a second time, before it stages anything.
      const { readStoredItems } = yield* editedAfterRead({ host, read: 1 })
      const command = yield* prepare({ ...press(host), shown, readStoredItems }, host)
      const saved = yield* Effect.flatMap(
        host.plans.get({ organizationId: ana.organizationId, commandId }),
        Effect.fromOption
      )
      // Read again after the comparison, the version would be v2 and the confirm would write over the edit.
      expect(A.map(saved.replacements, (one) => one.version)).toEqual([O.some("v1")])
      const receipt = yield* host.server.ConfirmImport(command, { commandId })
      const settled = yield* itemsWritten({ host, receipt })
      expect(settled.state).toMatchObject({ status: "Imported", writtenAt: 2, created: 1, updated: 0, notImported: 2 })
      const versions = yield* host.itemRows.versions([keyOf("AAA-0002")], ana.organizationId)
      expect(HashMap.get(versions, keyOf("AAA-0002"))).toEqual(O.some("v2"))
    }, Effect.scoped)
  )

  it.effect(
    "a press is refused when a person edits the bolt between the two reads, and the edit is kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Success<Prepared> | Effect.Error<ItemCreate>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      yield* host.itemSent(boltCreated(host))
      const shown = yield* shownDigest
      const { readStoredItems } = yield* editedAfterRead({ host, read: 0 })
      yield* refusedUnstaged({ host, pressed: { ...press(host), shown, readStoredItems } })
      const versions = yield* host.itemRows.versions([keyOf("AAA-0002")], ana.organizationId)
      expect(HashMap.get(versions, keyOf("AAA-0002"))).toEqual(O.some("v2"))
    }, Effect.scoped)
  )

  it.effect(
    "a press is refused when an import ends writing the bolt after it was read, and the next press takes its version",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Success<Prepared> | NoPlan | Effect.Error<ConfirmEffect> | Effect.Error<ItemCreate>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      yield* host.itemSent(boltCreated(host))
      const shown = yield* shownDigest
      // The other import's version lands at the revision the bolt had, and that import is then no longer writing.
      const lands = host.itemSent(boltEdited(host)).pipe(Effect.orDie, Effect.as(false))
      yield* refusedUnstaged({ host, pressed: { ...press(host), shown, readWriting: () => lands } })
      const command = yield* prepare({ ...press(host), shown }, host)
      const saved = yield* Effect.flatMap(
        host.plans.get({ organizationId: ana.organizationId, commandId }),
        Effect.fromOption
      )
      expect(A.map(saved.replacements, (one) => one.version)).toEqual([O.some("v2")])
      // Refused, it would fail this test.
      yield* host.server.ConfirmImport(command, { commandId })
    }, Effect.scoped)
  )

  it.effect(
    "a press is refused when the bolt is stored again under a new id after the items were read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrepareFailure | Effect.Success<Prepared>, Scope.Scope> {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const shown = yield* shownDigest
      const again = A.map(confirmStock, (item) =>
        item.id === boltId
          ? StoredItem.make(Struct.assign(item, { id: ItemId.make("00000000-0000-4000-8000-000000000009") }))
          : item
      )
      const stock = yield* Ref.make<ReadonlyArray<StoredItem>>(confirmStock)
      const readStoredItems = (keys: ReadonlyArray<string>) =>
        stock.pipe(
          Ref.get,
          Effect.map(itemsUnder(keys)),
          Effect.flatMap((items) => withVersions({ organizationId: ana.organizationId, items })),
          Effect.provideService(ItemRowStore, host.itemRows)
        )
      const readWriting = () => stock.pipe(Ref.set<ReadonlyArray<StoredItem>>(again), Effect.as(false))
      yield* refusedUnstaged({ host, pressed: { ...press(host), shown, readStoredItems, readWriting } })
    }, Effect.scoped)
  )

  it.effect(
    "a press is refused when the bolt has no version at the first read and one at the second",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Success<Prepared> | Effect.Error<ItemCreate>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const shown = yield* shownDigest
      const lands = host.itemSent(boltCreated(host)).pipe(Effect.orDie, Effect.as(false))
      yield* refusedUnstaged({ host, pressed: { ...press(host), shown, readWriting: () => lands } })
    }, Effect.scoped)
  )

  it.effect(
    "a press is refused when an import stores its new crate after the items were read, and the next reads it as there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrepareFailure | Effect.Success<Prepared>, Scope.Scope> {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const stock = yield* Ref.make<ReadonlyArray<StoredItem>>(confirmStock)
      const readStoredItems = () =>
        stock.pipe(
          Ref.get,
          Effect.flatMap((items) => withVersions({ organizationId: ana.organizationId, items })),
          Effect.provideService(ItemRowStore, host.itemRows)
        )
      const readWriting = () => stock.pipe(Ref.set<ReadonlyArray<StoredItem>>(stockWithCrate), Effect.as(false))
      const pressed = { ...press(host), readStoredItems, readWriting }
      yield* refusedUnstaged({ host, pressed })
      const again = yield* prepare(pressed, host)
      expect([again.created, again.updated, again.already]).toEqual([0, 1, 2])
    }, Effect.scoped)
  )

  it.effect(
    "a press is refused when an import stores an item under a SKU a person typed, after the items were read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Success<Prepared> | Effect.Error<ReturnType<Hosted["member"]["DecideRow"]>>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      yield* host.member.DecideRow({
        importId,
        row: RowId.make("row-2"),
        step: "type-sku",
        sawGroup: 0,
        covered: false,
        asItReads: false,
        opening: 0,
        saw: 0,
        sawUndone: 0,
        flags: '{"edits":{"sku":"TYP-0009"}}',
        madeOn: 0,
        label: "Type a SKU",
        redoes: O.none(),
        notice: ""
      })
      yield* host.drain
      const typed = A.map(A.take(stockWithCrate, 1), (crate) =>
        StoredItem.make(Struct.assign(crate, { sku: "TYP-0009" }))
      )
      const stock = yield* Ref.make<ReadonlyArray<StoredItem>>(confirmStock)
      const readStoredItems = (keys: ReadonlyArray<string>) =>
        stock.pipe(
          Ref.get,
          Effect.map(itemsUnder(keys)),
          Effect.flatMap((items) => withVersions({ organizationId: ana.organizationId, items })),
          Effect.provideService(ItemRowStore, host.itemRows)
        )
      const readWriting = () =>
        stock.pipe(Ref.set<ReadonlyArray<StoredItem>>([...confirmStock, ...typed]), Effect.as(false))
      yield* refusedUnstaged({ host, pressed: { ...press(host), seen: 2, readStoredItems, readWriting } })
    }, Effect.scoped)
  )

  it.effect(
    "the plans other imports staged and never confirmed do not hold a press back, however many there are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrepareFailure | NoPlan, Scope.Scope> {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const { decisions } = yield* host.drafts.read(importId)
      const { open, second } = yield* secondImport({ host, decisions, table: confirmTable })
      yield* prepare(press(host), host)
      const saved = yield* Effect.flatMap(
        host.plans.get({ organizationId: ana.organizationId, commandId }),
        Effect.fromOption
      )
      // More of them than are asked about at once, each naming the crate and the bolt the second import writes.
      const unconfirmed = A.makeBy(10, (index) => {
        const last = index + 10
        const draft = ImportId.make(`00000000-0000-4000-8000-0000000001${last}`)
        return StagedConfirmPlan.make(
          Struct.assign(saved, {
            commandId: ConfirmId.make(`00000000-0000-4000-8000-0000000002${last}`),
            plan: ConfirmPlan.make(Struct.assign(saved.plan, { draft }))
          })
        )
      })
      yield* Effect.forEach(unconfirmed, (plan) => host.plans.stage({ organizationId: ana.organizationId, plan }), {
        concurrency: 1,
        discard: true
      })
      const others = yield* host.plans.unwritten({ organizationId: ana.organizationId, except: laterImport })
      expect(others).toHaveLength(11)
      const taken = yield* prepare(second, open)
      expect([taken.importId, taken.created, taken.updated]).toEqual([laterImport, 1, 1])
    }, Effect.scoped)
  )

  it.effect(
    "an import still writes the items its plan names, stored already or not, until they are written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Error<ConfirmEffect> | SnapshotFailure,
      Scope.Scope
    > {
      const { host, started, release } = yield* heldWriting()
      const shown = yield* shownDigest
      const [crate, bolt, nut] = [keyOf("AAA-0001"), keyOf("AAA-0002"), keyOf("AAA-0003")]
      const later = { host, importId: laterImport, organizationId: ana.organizationId }
      const command = yield* prepare({ ...press(host), shown }, host)
      // Staged and never sent: nothing is being written, so nothing waits for it.
      const unsent = yield* stillWrites({ ...later, items: [crate, bolt] })
      expect(unsent).toBe(false)
      const receipt = yield* host.server.ConfirmImport(command, { commandId })
      const writing = yield* Effect.forkScoped(host.drain)
      yield* Deferred.await(started)
      const during = yield* Effect.all(
        {
          // A Ready row of the first import: no table holds the crate yet.
          notStoredYet: stillWrites({ ...later, items: [crate] }),
          replaced: stillWrites({ ...later, items: [bolt] }),
          // Already there in the first import's file, so its plan writes nothing of it.
          already: stillWrites({ ...later, items: [nut] }),
          itsOwnPress: stillWrites({ ...later, importId, items: [crate, bolt] }),
          anotherOrganization: stillWrites({ ...later, organizationId: "org_northline", items: [crate, bolt] })
        },
        { concurrency: 1 }
      ).pipe(Effect.ensuring(Deferred.succeed(release, undefined)))
      expect(during).toEqual({
        notStoredYet: true,
        replaced: true,
        already: false,
        itsOwnPress: false,
        anotherOrganization: false
      })
      yield* Fiber.join(writing)
      yield* itemsWritten({ host, receipt })
      const after = yield* stillWrites({ ...later, items: [crate, bolt] })
      expect(after).toBe(false)
    }, Effect.scoped)
  )

  it.effect(
    "a second import's press is refused while the first writes an item both replace, and staged once it has",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Success<Prepared> | Effect.Error<ConfirmEffect> | SnapshotFailure,
      Scope.Scope
    > {
      const { host, started, release } = yield* heldWriting()
      const shown = yield* shownDigest
      const { decisions } = yield* host.drafts.read(importId)
      const { open, second } = yield* secondImport({ host, decisions, table: confirmTable })
      const command = yield* prepare({ ...press(host), shown }, host)
      const receipt = yield* host.server.ConfirmImport(command, { commandId })
      const writing = yield* Effect.forkScoped(host.drain)
      yield* Deferred.await(started)
      const refused = yield* prepare(second, open).pipe(
        Effect.flip,
        Effect.ensuring(Deferred.succeed(release, undefined))
      )
      expect(refused).toEqual(ItemsStillBeingWritten.make({}))
      const unstaged = yield* secondStaged(host)
      expect(unstaged).toEqual(O.none())
      yield* Fiber.join(writing)
      yield* itemsWritten({ host, receipt })
      yield* prepare(second, open)
      const staged = yield* secondStaged(host)
      expect(O.map(staged, (plan) => plan.draft)).toEqual(O.some(laterImport))
    }, Effect.scoped)
  )

  it.effect(
    "a press with a new item the first import is still writing is refused, and reads it as already there once written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Success<Prepared> | Effect.Error<ConfirmEffect> | SnapshotFailure | NoPlan,
      Scope.Scope
    > {
      const { host, started, release } = yield* heldWriting()
      const shown = yield* shownDigest
      // With no decision on the bolt, the crate is the only item the second import writes: a new one, stored nowhere.
      const { open, second } = yield* secondImport({ host, decisions: [], table: confirmTable })
      const command = yield* prepare({ ...press(host), shown }, host)
      const receipt = yield* host.server.ConfirmImport(command, { commandId })
      const writing = yield* Effect.forkScoped(host.drain)
      yield* Deferred.await(started)
      const refused = yield* prepare(second, open).pipe(
        Effect.flip,
        Effect.ensuring(Deferred.succeed(release, undefined))
      )
      expect(refused).toEqual(ItemsStillBeingWritten.make({}))
      const unstaged = yield* secondStaged(host)
      expect(unstaged).toEqual(O.none())
      yield* Fiber.join(writing)
      yield* itemsWritten({ host, receipt })
      // Pressed again under the same id, against what is stored by then.
      const readStoredItems = () =>
        withVersions({ organizationId: ana.organizationId, items: stockWithCrate }).pipe(
          Effect.provideService(ItemRowStore, host.itemRows)
        )
      const again = yield* prepare({ ...second, readStoredItems }, open)
      expect([again.created, again.updated, again.already, again.notImported]).toEqual([0, 0, 2, 2])
      const staged = yield* Effect.flatMap(secondStaged(host), Effect.fromOption)
      expect(outcomesOf(staged.rows)).toContainEqual(["AAA-0001", "Already"])
    }, Effect.scoped)
  )

  it.effect(
    "a press with a new item nobody is writing is staged while the first import writes others",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Error<ConfirmEffect> | NoPlan,
      Scope.Scope
    > {
      const { host, started, release } = yield* heldWriting()
      const shown = yield* shownDigest
      const table = stagedTableOf({
        fileName: "later.csv",
        headings: ["SKU", "Name", "Category", "Unit", "Cost"],
        lines: [{ SKU: "AAA-0009", Name: "Washer", Category: "components", Unit: "EA", Cost: "1" }]
      })
      const { open, second } = yield* secondImport({ host, decisions: [], table })
      const command = yield* prepare({ ...press(host), shown }, host)
      yield* host.server.ConfirmImport(command, { commandId })
      yield* Effect.forkScoped(host.drain)
      yield* Deferred.await(started)
      const taken = yield* prepare(second, open).pipe(Effect.ensuring(Deferred.succeed(release, undefined)))
      expect(taken.created).toBe(1)
      const staged = yield* Effect.flatMap(secondStaged(host), Effect.fromOption)
      expect(outcomesOf(staged.rows)).toEqual([["AAA-0009", "Ready"]])
    }, Effect.scoped)
  )

  it.effect(
    "the plan names who decided each row: its own decision, a row left out for the one kept, and a typed value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrepareFailure | NoPlan, Scope.Scope> {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const washer = { SKU: "AAA-0012", Name: "Washer", Category: "components", Unit: "EA", Cost: "1" }
      const table = stagedTableOf({
        fileName: "decided.csv",
        headings: ["SKU", "Name", "Category", "Unit", "Cost"],
        lines: [
          { ...washer, SKU: "AAA-0011", Name: "Oak Crate" },
          { ...washer, SKU: "AAA-0011", Name: "Pine Crate" },
          washer,
          { ...washer, SKU: "AAA-0013", Name: "" }
        ]
      })
      const decisions = [
        DecisionRow.make({
          row: RowId.make("row-2"),
          by: "priya",
          holds: 1,
          decision: RowDecision.fromFlags({ kept: true })
        }),
        DecisionRow.make({
          row: RowId.make("row-4"),
          by: "marcus",
          holds: 1,
          decision: RowDecision.fromFlags({ out: true })
        }),
        DecisionRow.make({
          row: RowId.make("row-5"),
          by: "elena",
          holds: 1,
          decision: RowDecision.fromFlags({ edits: { name: "Screw" } })
        })
      ]
      const { open, second } = yield* secondImport({ host, decisions, table })
      yield* prepare(second, open)
      const plan = yield* Effect.flatMap(secondStaged(host), Effect.fromOption)
      expect(outcomesOf(plan.rows)).toEqual([
        ["AAA-0011", "Ready"],
        ["AAA-0011", "NotImported"],
        ["AAA-0012", "NotImported"],
        ["AAA-0013", "Ready"]
      ])
      expect(leftOutNames(plan)).toEqual([
        [3, O.some("Member priya")],
        [4, O.some("Member marcus")]
      ])
      const typed = A.map(A.filter(plan.rows, PlannedRow.guards.Ready), ({ rowNumber, changes }) => [
        rowNumber,
        A.getSomes(A.map(changes, (change) => change.decidedByName))
      ])
      expect(typed).toEqual([
        [2, []],
        [5, ["Member elena"]]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "the plan names the member whose group choice left rows out, on each of them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrepareFailure | GroupFailure | NoPlan, Scope.Scope> {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      yield* host.member.DecideGroup(leaveOutTwo)
      yield* host.drain
      yield* prepare({ ...press(host), seen: 2 }, host)
      const { plan } = yield* Effect.flatMap(
        host.plans.get({ organizationId: ana.organizationId, commandId }),
        Effect.fromOption
      )
      // The row with no name waits for a decision, so nobody left it out.
      expect(leftOutNames(plan)).toEqual([
        [2, O.some("Member ana")],
        [3, O.some("Member ana")]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "a stale seen wins over a digest mismatch, and a current press with that mismatch is refused too",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | Effect.Success<ConfirmEffect>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const before = host.commits()
      // The screen's picture is one change behind, and its digest differs from the new plan's.
      const command = yield* prepare({ ...press(host), seen: 0 }, host)
      expect(command.planAt).toBe(1)
      expect(command.plan).not.toBe(command.shown)
      const staleRefusal = yield* Effect.flip(host.server.ConfirmImport(command, { commandId }))
      expect(staleRefusal).toEqual(ReviewMovedOn.make({ last: 1 }))
      const otherId = ConfirmId.make("00000000-0000-4000-8000-000000000018")
      const current = yield* prepare({ ...press(host), commandId: otherId }, host)
      const digestRefusal = yield* Effect.flip(host.server.ConfirmImport(current, { commandId: otherId }))
      expect(digestRefusal).toEqual(NotWhatWasShown.make({}))
      expect(host.commits()).toBe(before)
    }, Effect.scoped)
  )

  it.effect(
    "the bound expires with no plan when the draft's place is one change behind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrepareFailure | Effect.Success<Prepared>, Scope.Scope> {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const read: DraftStoreShape["read"] = (id) =>
        Effect.map(host.drafts.read(id), (written) =>
          DraftRead.make(Struct.assign(written, { place: DraftPlace.make({ change: 0, standing: "Open" }) }))
        )
      const comparisons = yield* Ref.make(0)
      const readStoredItems = (keys: ReadonlyArray<string>) =>
        comparisons.pipe(Ref.update(Num.increment), Effect.andThen(press(host).readStoredItems(keys)))
      const pending = yield* prepare(
        { ...press(host), readStoredItems },
        { ...host, drafts: { ...host.drafts, read } }
      ).pipe(Effect.flip, Effect.forkScoped)
      yield* TestClock.adjust("49 millis")
      expect(pending.pollUnsafe()).toBeUndefined()
      const compared = yield* Ref.get(comparisons)
      expect(compared).toBe(0)
      yield* TestClock.adjust("1 millis")
      const refused = yield* Fiber.join(pending)
      expect(refused).toEqual(ConfirmStillSaving.make({}))
      const unstaged = yield* host.plans.get({ organizationId: "org_prairie", commandId })
      expect(unstaged).toEqual(O.none())
    }, Effect.scoped),
    { timeout: 3000 }
  )

  it.effect(
    "a group count does not release the plan until the group's rows are written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrepareFailure | GroupFailure | NoPlan, Scope.Scope> {
      const host = yield* hosted({ holdGroup: true, beforeWriting: Effect.void })
      yield* host.member.DecideGroup({
        importId,
        step: "leave-out-two",
        opening: 0,
        seen: 1,
        madeOn: 0,
        patch: '[{"kind":"leaveOut"}]',
        rows: '[["row-2","row-3"]]',
        count: 2,
        label: "2 rows",
        redoes: O.none(),
        notice: ""
      })
      yield* host.drain
      const committed = yield* host.readLastChange
      const written = yield* host.drafts.read(importId)
      expect(committed).toBe(2)
      expect(written.place.change).toBe(1)
      const facts = yield* host.drafts.facts(importId)
      expect(A.some(A.filter(facts, DraftFact.guards.Counted), (fact) => fact.change === 2 && fact.group)).toBe(true)
      expect(A.some(facts, DraftFact.guards.Group)).toBe(false)
      const pending = yield* prepare({ ...press(host), seen: 2, timeout: "100 millis" }, host).pipe(Effect.forkScoped)
      yield* TestClock.adjust("25 millis")
      expect(pending.pollUnsafe()).toBeUndefined()
      const unstaged = yield* host.plans.get({ organizationId: "org_prairie", commandId })
      expect(unstaged).toEqual(O.none())
      yield* host.releaseGroup
      const released = yield* host.drafts.read(importId)
      expect(released.place.change).toBe(2)
      yield* TestClock.adjust("25 millis")
      const command = yield* Fiber.join(pending)
      expect(command.planAt).toBe(2)
      expect([command.created, command.updated, command.already, command.notImported]).toEqual([0, 0, 1, 3])
      const saved = yield* Effect.flatMap(
        host.plans.get({ organizationId: "org_prairie", commandId }),
        Effect.fromOption
      )
      expect(A.map(A.filter(saved.plan.rows, PlannedRow.guards.NotImported), (row) => row.rowNumber)).toEqual([2, 3, 5])
    }, Effect.scoped)
  )

  it.effect(
    "planAt names the rows read even when the place has advanced since the wait",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrepareFailure, Scope.Scope> {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const reads = yield* Ref.make(0)
      const read: DraftStoreShape["read"] = Effect.fn("Test.readDraft")(function* (importId): Effect.fn.Return<
        DraftRead,
        StorageUnavailable
      > {
        const number = yield* Ref.getAndUpdate(reads, Num.increment)
        const written = yield* host.drafts.read(importId)
        return number === 0
          ? DraftRead.make(Struct.assign(written, { place: DraftPlace.make({ change: 0, standing: "Open" }) }))
          : written
      })
      const input = { ...press(host), seen: 0, readLastChange: Effect.succeed(0) }
      const command = yield* prepare(input, { ...host, drafts: { ...host.drafts, read } })
      expect(command.planAt).toBe(1)
    }, Effect.scoped)
  )

  it.effect(
    "fails when the import's file cannot be read, and stages nothing, however up to date the draft is",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Success<PrepareEffect> | StorageUnavailable | S.SchemaError,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const input = press(host)
      const unread = StorageUnavailable.make({ during: "Read" })
      const refused = yield* prepareConfirm(input).pipe(
        Effect.provideService(DraftStore, Struct.assign(host.drafts, { compared: () => Effect.fail(unread) })),
        Effect.provideService(ConfirmPlanStore, host.plans),
        Effect.flip
      )
      expect(refused).toEqual(unread)
      const staged = yield* host.plans.get({ organizationId: input.organizationId, commandId: input.commandId })
      expect(staged).toEqual(O.none())
    }, Effect.scoped)
  )

  it.effect(
    "refuses to reuse another import's staged plan under the same command id",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PrepareFailure | NoPlan | Effect.Success<Prepared>,
      Scope.Scope
    > {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      const input = press(host)
      yield* prepare(input, host)
      const key = { organizationId: input.organizationId, commandId: input.commandId }
      const before = yield* host.plans.get(key).pipe(Effect.flatMap(Effect.fromOption))
      const other = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
      expect(other).not.toBe(input.importId)
      const refused = yield* prepare({ ...input, importId: other }, host).pipe(Effect.flip)
      expect(refused).toEqual(notThere)
      const after = yield* host.plans.get(key)
      expect(after).toEqual(O.some(before))
    }, Effect.scoped)
  )

  it.effect(
    "staging the same command id twice keeps the first plan and returns it to both callers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PrepareFailure | NoPlan, Scope.Scope> {
      const host = yield* hosted({ holdGroup: false, beforeWriting: Effect.void })
      yield* prepare(press(host), host)
      const staged = yield* Effect.flatMap(
        host.plans.get({ organizationId: "org_prairie", commandId }),
        Effect.fromOption
      )
      const changed = StagedConfirmPlan.make(Struct.assign(staged, { planAt: 2, digest: "different" }))
      const answer = yield* host.plans.stage({ organizationId: "org_prairie", plan: changed })
      const saved = yield* host.plans.get({ organizationId: "org_prairie", commandId })
      expect(answer).toEqual(staged)
      expect(saved).toEqual(O.some(staged))
    }, Effect.scoped)
  )
})
