/**
 * A registry with a stand-in for the catalog's API client: each test gives the few endpoints it calls, and an import
 * as the server would send it with only the fields the rule under test reads.
 *
 * On the test's own clock. In an `it.effect` test (its `TestClock` stands at 0 until the test moves it), build the
 * registry with the test's time, and every runtime the catalog's screens use keeps that time: the atoms' API runtime
 * (`provideApi`, held for the test's life), the runtime of the calls `configureCatalog` binds (`call`, `callWrite`
 * with its retries, `fork`) and `catalogRuntime()` (the take-up's claim, the draft's saver, the upload). So does every
 * time our code stamps through `apiNow` (`@inventory/client/Api.runtime`): a write's `lastAnswered`, a notice's `at` and the
 * 30 days it is kept from, the assistant's entry ids, the review's `savedAt`. On a clock nobody moved each of these is
 * 0: two entries the assistant adds then share an id, and a read that leaves after a write's answer leaves at the same
 * time unless the test adjusts between them. Then nothing waits for real:
 *
 *     it.effect("…", Effect.fnUntraced(function* (): Effect.fn.Return<void> {
 *       const registry = yield* registryOnTestClock({ ...registryStart, retryWrites: true, endpoints })
 *       registry.mount(importViewOf(importId))
 *       yield* settle
 *       yield* TestClock.adjust("480 millis") // a write's second try: 400 ms, and a fifth for the jitter
 *       yield* settle
 *     }))
 *
 * `registryOnTestClock` scopes the registry and its runtimes to the test. A fixture that shares the same test clock
 * between visits can pass its layer explicitly to `registryOnTime`. `registryFor` builds a live registry.
 *
 * `configureCatalog` is module-wide: the last registry built binds the catalog for the whole file. Each `registryFor`
 * binds it again, so a test that builds its own registry is on its own runtimes; a test that calls `configureCatalog`
 * itself afterward puts `time` into its own runtimes too, with `onTestClock(layer)` or
 * `ManagedRuntime.make(time)`, or its calls stay on the wall clock. A test that builds no registry runs on whatever
 * the file's last one bound.
 *
 * A stand-in server that answers after N millis of test time: `answersAfter("200 millis")(Effect.succeed(rows))`, or
 * `Effect.delay(answer, "200 millis")`. The request stays out until the test moves the clock past it
 * (`TestClock.adjust`). It waits on the clock of the runtime it runs on: test time only on a registry built with the
 * test's time; on a live one it is a real wait that the waits law does not see. A stand-in held by a `Deferred` the
 * test completes needs no time at all.
 *
 * Moving time: `yield* TestClock.adjust(d)` runs every sleep due by then, in order. A wait in the test's own fiber
 * hangs (nothing moves the clock while it waits): fork it, adjust, then join. A write's retries are 400 ms
 * exponential, jittered between 0.8 and 1.2 times each step: adjust by 1.2 times the step (480 ms, then 960 ms). The
 * take-up's claim is kept 500 ms (`claimKept`).
 *
 * Letting async work finish without a real sleep: `yield* settle` gives every fiber already started its turns of the
 * scheduler with time standing still (an answer given, the turn `later` waits, the follower's next save), and
 * returns. It counts turns, not millis. A chain longer than its turns takes a second `settle`; an adjust returns once
 * the woken fibers have run, but what they leave to `later` needs a `settle` after it.
 *
 * What never follows the test's clock, because a library reads the wall clock there:
 *
 * - the atom registry schedules its idle sweep with `setTimeout` and reads `Date.now()`;
 * - `Atom.swr` checks freshness with `Date.now()`;
 * - `Atom.debounce` waits on `setTimeout`.
 *
 * A test that crosses one of these fakes the library's wall clock with vi for its own run: `yield* libraryClockFaked`
 * first, before the registry is built, then `yield* libraryTimePasses("400 millis")` where the library's time has to
 * pass (vi's fake `setTimeout`, `clearTimeout` and `Date`, never `shouldAdvanceTime`), with a comment naming the
 * library operation being advanced. A wait that needs a different arrangement is recorded as a candidate exception.
 * Import the shared clock helpers from `@inventory/client/TestWorld`.
 *
 * The repository's `sayError` logger and `request` (`@inventory/client/Http.browser`) run on separate runtimes.
 * The catalog fixture supplies its clock only to the runtimes it builds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { unsafeAssert } from "@beep/unsafe-assert"

import { ItemChanged, ItemNotFound } from "@inventory/catalog-contract/Catalog.contract"
import { ImportView, PastImportList } from "@inventory/catalog-contract/Import/Import.read"
import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemFacets } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import type { CatalogApiClient, CatalogClientShape } from "@inventory/catalog-web/Catalog.runtime"
import { CatalogClient, configureCatalog } from "@inventory/catalog-web/Catalog.runtime"
import { withEdit } from "@inventory/catalog-web/Items/ItemEditor.rules"
import { apiRuntime, forgetReads, provideApi } from "@inventory/client/Api.runtime"
import { makeApi } from "@inventory/client/Call.runtime"
import { provideMember, provideWhoIsSignedInAsked } from "@inventory/client/Member.runtime"
import { settle, testTime } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"

import { modelWorld } from "./modelWorld.ts"

/** The catalog model's member client, as a test gives the model's reads. */
type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>

declare const typedClient: CatalogApiClient
export type SuggestAnswer = Effect.Success<ReturnType<typeof typedClient.imports.suggest<"decoded-only">>>

type EndpointStandIns = {
  readonly [Group in keyof CatalogApiClient]?: {
    readonly [Endpoint in keyof CatalogApiClient[Group]]?: CatalogApiClient[Group][Endpoint] extends (
      ...args: infer Args
    ) => Effect.Effect<infer Value, infer _Error, infer Requirements>
      ? (...args: Args) => Effect.Effect<Value, unknown, Requirements>
      : never
  }
}

/** Test endpoints use decoded responses, with every unprovided endpoint failing if accidentally called. */
export const catalogClientWith = (endpoints: EndpointStandIns): CatalogApiClient => {
  const unused = () => Effect.die(Invariant.make({ message: "The test called an endpoint it did not provide" }))
  return unsafeAssert<CatalogApiClient>(
    {
      imports: {
        open: unused,
        confirmed: unused,
        beginUpload: unused,
        putChunk: unused,
        finishUpload: unused,
        discardUpload: unused,
        download: unused,
        recordReviewDownload: unused,
        get: unused,
        table: unused,
        match: unused,
        suggest: unused,
        commit: unused,
        takeBack: unused,
        reopen: unused,
        remove: unused,
        ...endpoints.imports
      },
      items: { edit: unused, ...endpoints.items },
      assistant: { view: unused, ...endpoints.assistant }
    },
    "HttpApiClient endpoint methods quantify over responseMode and select conditional return types; these test stand-ins implement only the decoded response mode used by the catalog screens, and tests provide every endpoint they exercise."
  )
}

/**
 * What the Items page asks the catalog's model, the import's status a confirm or a take-back follows, and the lists of
 * confirmed imports and of the values imports wrote.
 */
type ItemsReads = {
  readonly page: MemberClient["ItemsPage"]
  readonly facets: MemberClient["ItemFacets"]
  readonly status: MemberClient["ImportStatus"]["watch"]
  readonly past: MemberClient["PastImports"]
  readonly changes: MemberClient["ImportChanges"]
}

/**
 * The reads of a model no test asked anything of: the page dies as never provided, the filters offer what an empty
 * organization has, an import's status never says anything, and no import was confirmed or changed a value.
 */
export const itemsModelStart: ItemsReads = {
  page: () => Effect.die(Invariant.make({ message: "The test asked ItemsPage, which it did not provide" })),
  facets: () => Effect.succeed(emptyFacets),
  status: () => Stream.never,
  past: () => Effect.succeed(PastImportList.make({ imports: [], older: 0 })),
  changes: () => Effect.succeed([])
}

/** The member the stand-in model's client is signed in as. */
const modelOwner = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Prairie"
})

/**
 * A member client of the catalog's model that answers the Items page's two reads, the two lists of imports and the
 * import status a confirm or a take-back follows with `reads`; every other read and command is the model's own, over an empty import.
 */
export const itemsModelWith = Effect.fnUntraced(function* (
  reads: ItemsReads
): Effect.fn.Return<MemberClient, never, Scope.Scope> {
  const world = yield* modelWorld({ importId, table: emptyTable, owner: modelOwner, members: [modelOwner] })
  const member = yield* world.memberAs(modelOwner)
  const client: MemberClient = {
    ...member,
    ItemsPage: reads.page,
    ItemFacets: reads.facets,
    PastImports: reads.past,
    ImportChanges: reads.changes,
    ImportStatus: { ...member.ImportStatus, watch: reads.status }
  }
  return client
})

/** What the Items page asks first: the first page, nothing searched, sorted or filtered. */
const firstItems = ItemQuery.make({ page: 1, perPage: 50, sorting: [], filters: [], joinOperator: "and", search: "" })

/**
 * The version of an item at a revision: the create's is `r1`, and an edit made on revision n names `rn` as the version
 * it was made on and makes `r(n+1)`. `ItemRows` counts one revision a write, so the page's revision and the model's
 * version say the same thing.
 */
const versionAt = (revision: number): string => `r${revision}`

/** An item the catalog's real model keeps in memory, and the item endpoints of a server that sends to it. */
interface ModelItem {
  /** The model's own member client, signed in as the item's editor: every read and command is the model's. */
  readonly member: MemberClient
  /** The item as the Items page reads it now, once `ItemRows` has written what the model recorded. */
  readonly stored: Effect.Effect<StoredItem>
  /**
   * The edit endpoint over the model: the person's edit is sent as `EditItem` on the version of the revision they saw,
   * and `Item` itself takes it or refuses it; the answer is the item as the page reads it after `ItemRows` wrote it.
   */
  readonly edit: (request: {
    readonly params: { readonly id: ItemId }
    readonly payload: ItemEdit
  }) => Effect.Effect<StoredItem, ItemChanged | ItemNotFound>
}

/**
 * `item` created in the catalog's real model in memory, as the member the stand-in model's client is signed in as,
 * with the edit endpoint of a server that sends each edit to the model.
 *
 * **Details**
 *
 * The endpoint keeps no rule of its own: whether an edit made on a revision is taken is `Item`'s `decide`, on the
 * version that revision names. The item's id and revision are the ones `ItemsPage` gives (1 as created, one more a
 * write), not `item`'s own.
 */
export const itemOnTheModel = Effect.fn("test.itemOnTheModel")(function* (
  item: StoredItem
): Effect.fn.Return<ModelItem, never, Scope.Scope> {
  const world = yield* modelWorld({ importId, table: emptyTable, owner: modelOwner, members: [modelOwner] })
  const member = yield* world.memberAs(modelOwner)
  const organizationId = modelOwner.organizationId
  const sku = skuKey(item)
  const sends = yield* Ref.make(0)
  const fieldsText = Effect.fn("test.itemOnTheModel.fields")(function* (of: StoredItem): Effect.fn.Return<string> {
    return yield* ItemFields.WriteFromJson.encodeEffect(fieldsOf(of)).pipe(Effect.orDie)
  })
  const read = Effect.fn("test.itemOnTheModel.read")(function* (): Effect.fn.Return<O.Option<StoredItem>> {
    yield* world.drain
    const page = yield* member.ItemsPage(firstItems).pipe(Effect.orDie)
    return A.findFirst(page.data, (row) => row.sku === item.sku)
  })
  const fields = yield* fieldsText(item)
  yield* world.createItem(
    CreateItem.Command.make({
      organizationId,
      sku,
      fields,
      version: versionAt(1),
      importId,
      confirm: "confirm-1",
      row: 2,
      part: 0
    })
  )
  // `ItemRows` writes the created row, so the page's first read finds the item.
  yield* world.drain
  const stored = read().pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
  const edit: ModelItem["edit"] = Effect.fn("test.itemOnTheModel.edit")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ItemId }
    readonly payload: ItemEdit
  }): Effect.fn.Return<StoredItem, ItemChanged | ItemNotFound> {
    const missing = ItemNotFound.make({ reason: "This item is not in your organization any more." })
    const held = yield* read().pipe(
      Effect.flatMap((found) => Effect.fromOption(found).pipe(Effect.mapError(() => missing)))
    )
    if (held.id !== params.id) return yield* missing
    const edited = withEdit(held, payload)
    const text = yield* fieldsText(edited)
    const { aisle, shelfCode } = yield* S.decodeEffect(
      S.Struct({ aisle: ItemRow.fields.aisle, shelfCode: ItemRow.fields.shelfCode })
    )(R.getSomes({ aisle: edited.aisleLabel, shelfCode: edited.shelfCode })).pipe(Effect.orDie)
    // Each send is its own command: a refused edit made on a revision is never answered as another one's receipt.
    const sent = yield* sends.pipe(Ref.getAndUpdate(Num.increment))
    yield* world.server
      .EditItem(
        {
          organizationId,
          sku,
          expect: versionAt(payload.revision),
          fields: text,
          aisle,
          shelfCode,
          version: versionAt(payload.revision + 1)
        },
        { commandId: `send/${sent}` }
      )
      .pipe(
        Effect.catchTags({
          ItemChanged: () =>
            read().pipe(
              Effect.flatMap(Effect.fromOption),
              Effect.orDie,
              Effect.flatMap((now) =>
                Effect.fail(
                  ItemChanged.make({ reason: `Someone changed ${now.sku} while you were editing it.`, item: now })
                )
              )
            ),
          ItemNotFound: () => Effect.fail(missing)
        }),
        // Anything else (no session, no role, a fault of the client) is the test's own mistake.
        Effect.catchIf(
          (error): error is ItemChanged | ItemNotFound => ItemChanged.is(error) || ItemNotFound.is(error),
          Effect.fail,
          Effect.die
        )
      )
    return yield* stored
  })
  return { member, stored, edit }
})

/** Exposes the test client through the same service the screen reads. */
export const catalogLayer = (client: CatalogApiClient): Layer.Layer<CatalogClient> =>
  Layer.sync(CatalogClient, () => {
    const imports: CatalogClientShape["imports"] = client.imports
    const items: CatalogClientShape["items"] = client.items
    const assistant: CatalogClientShape["assistant"] = client.assistant
    return CatalogClient.of({ imports, items, assistant })
  })

/**
 * A registry whose catalog client answers with `endpoints`; the calls made outside atoms (the review's saver) reach
 * the same stand-in. With `idleTTL`, it keeps an atom nobody reads for that long, as the app's does for 400 ms; with
 * `signedIn`, the member is read from that atom, as the app reads it from the session; with `time`, every runtime it
 * binds keeps that time (the test's, from `testTime`), and none does without it; with `model`, the model's reads
 * (`catalogModel.queried`) are asked of that member client; with `watchedOn`, the model's watches
 * (`catalogModel.watched`) are opened on that one, and without it a watch dies as unbound.
 */
export const registryStart = {
  idleTTL: O.none<number>(),
  signedIn: O.none<Parameters<typeof provideMember>[0]>(),
  asked: O.none<Parameters<typeof provideWhoIsSignedInAsked>[0]>(),
  retryWrites: false,
  model: O.none<MemberClient>(),
  watchedOn: O.none<MemberClient>()
}

/** What `registryFor` is given. */
type RegistryInput = {
  readonly endpoints: EndpointStandIns
  readonly idleTTL: O.Option<number>
  readonly signedIn: O.Option<Parameters<typeof provideMember>[0]>
  /** True while who is signed in is being asked again, as the app reads it from its session. */
  readonly asked: O.Option<Parameters<typeof provideWhoIsSignedInAsked>[0]>
  /** Writes go through the app's own `callWrite`: a failure that may pass is sent again, as it is in the app. */
  readonly retryWrites: boolean
  /** The member client the model's reads are asked of; none for a test that asks the model nothing. */
  readonly model: O.Option<MemberClient>
  /** The member client the model's watches are opened on; none for a test that follows no watch. */
  readonly watchedOn: O.Option<MemberClient>
}

/**
 * The registry on `time`: the three runtimes `configureCatalog` binds and the atoms' API runtime, each with `time`
 * merged in. The API runtime is held as in `@inventory/client/TestWorld` so an answer a test gives before
 * anything is read is stamped on the test's clock.
 */
const catalogRegistry = (options: {
  readonly input: RegistryInput
  readonly client: CatalogApiClient
  readonly time: Layer.Layer<never>
  readonly live: boolean
}): { readonly registry: AtomRegistry.AtomRegistry; readonly dispose: Effect.Effect<void> } => {
  const { client, input, time } = options
  // The calls are the app's own `makeApi`, over a runtime of the stand-in and the test's time.
  const apiCalls = catalogLayer(client).pipe(Layer.merge(time), ManagedRuntime.make)
  const api = makeApi(apiCalls, CatalogClient)
  const runtime = ManagedRuntime.make(time)
  const callWrite = input.retryWrites === true ? api.callWrite : api.call
  configureCatalog({
    call: options.live ? (use) => use(client) : api.call,
    callWrite: options.live && !input.retryWrites ? (use) => use(client) : callWrite,
    fork: options.live ? (use) => runtime.runFork(use(client)) : api.fork,
    runtime,
    apiPrefix: "/api/v1",
    model: O.map(input.watchedOn, (member) => ({
      liveClient: () => Layer.succeed(CatalogMemberApi.Client, member)
    }))
  })
  const registry = AtomRegistry.make({
    initialValues: [
      catalogLayer(client).pipe(
        Layer.merge(time),
        Layer.merge(
          // Held as a layer that adds nothing the runtime is typed with: what it provides is the test's promise.
          O.match(input.model, {
            onNone: (): Layer.Layer<never> => Layer.empty,
            onSome: (member): Layer.Layer<never> => Layer.succeedContext(Context.make(CatalogMemberApi.Client, member))
          })
        ),
        provideApi
      ),
      ...input.signedIn.pipe(O.map(provideMember), O.toArray),
      ...input.asked.pipe(O.map(provideWhoIsSignedInAsked), O.toArray)
    ],
    ...R.getSomes({ defaultIdleTTL: input.idleTTL })
  })
  const unmount = registry.mount(apiRuntime)
  return {
    registry,
    // Finish the interrupted calls' handlers while they can still reach the registry.
    dispose: runtime.disposeEffect.pipe(
      Effect.ensuring(apiCalls.disposeEffect),
      Effect.andThen(settle),
      Effect.ensuring(
        Effect.sync(() => {
          // Queries normally keep a read when its screen unmounts. Clear those holds on page teardown.
          forgetReads()
          unmount()
          // Run atom finalizers while they can still write their final events.
          registry.reset()
          registry.dispose()
        })
      )
    )
  }
}

/** A scoped registry whose runtimes use Effect's live clock. */
export const registryFor = Effect.fnUntraced(function* (
  input: RegistryInput
): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
  const fixture = yield* Effect.acquireRelease(
    Effect.sync(() =>
      catalogRegistry({ input, client: catalogClientWith(input.endpoints), time: Layer.empty, live: true })
    ),
    (fixture) => fixture.dispose
  )
  return fixture.registry
})

/** Shares an explicitly chosen clock and disposes its timed registry when the caller's scope closes. */
export const registryOnTime = Effect.fnUntraced(function* (
  options: RegistryInput & { readonly time: Layer.Layer<never> }
): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
  const fixture = yield* Effect.acquireRelease(
    Effect.sync(() =>
      catalogRegistry({ input: options, client: catalogClientWith(options.endpoints), time: options.time, live: false })
    ),
    (fixture) => fixture.dispose
  )
  return fixture.registry
})

/** A scoped registry on the clock of the test that builds it. */
export const registryOnTestClock = Effect.fnUntraced(function* (
  input: RegistryInput
): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
  const time = yield* testTime
  return yield* registryOnTime({ ...input, time })
})

/** The id an import has when a test needs only one. */
export const importId = ImportId.make("00000000-0000-4000-8000-000000000001")

/** Another import's id: the review's saver is one per import for the page's life, so each test takes its own. */
export const importNo = (n: number): ImportId =>
  ImportId.make(`00000000-0000-4000-8000-0000000001${Str.padStart(2, "0")(String(n))}`)

/** An import's view with the fields the draft rules read; the rest is never looked at. */
export const viewAt = (parts: Partial<ImportView> & { readonly revision: number }): ImportView =>
  ImportView.make({
    id: importId,
    fileName: "items.csv",
    status: "Open",
    decisions: {},
    suggestions: [],
    choices: [],
    startedBy: "Dana Whitfield",
    createdAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
    rowCount: 0,
    storedItems: [],
    mapping: [],
    unusedColumns: [],
    createdRows: [],
    createdIds: [],
    progress: { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 0, fixedRows: 0, fixedCells: 0, rows: 0 },
    result: O.none(),
    takeBack: { confirms: [], removable: 0, restorable: 0, changed: [], changedCount: 0, kept: [], keptCount: 0 },
    // Never confirmed, unless the test says otherwise.
    history: [],
    // No match took anything back, unless the test says otherwise.
    takenBack: [],
    ...parts
  })

/** A complete empty staged CSV for tests whose concern is the surrounding page state. */
export const emptyTable = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: [{ index: 0, letter: "A", label: "SKU" }],
  rows: [],
  notes: []
})
/** The facets of an organization with no items. */
export const emptyFacets = ItemFacets.make({
  total: 0,
  category: [],
  uom: [],
  isActive: [],
  lotTracked: [],
  unitCost: { min: O.none(), max: O.none() },
  quantityOnHand: { min: O.none(), max: O.none() }
})
