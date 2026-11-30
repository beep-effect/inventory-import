/**
 * A registry with a stand-in for the catalog's API client: each test gives the few endpoints it calls, and an import
 * as the server would send it with only the fields the rule under test reads.
 *
 * On the test's own clock. In an `it.effect` test (its `TestClock` stands at 0 until the test moves it), build the
 * registry with the test's time, and every runtime the catalog's screens use keeps that time: the atoms' API runtime
 * (`provideApi`, held for the test's life), the runtime of the calls `configureCatalog` binds (`call`, `callWrite`
 * with its retries, `fork`) and `catalogRuntime()` (the take-up's claim, the draft's saver, the upload). So does every
 * time our code stamps through `apiNow` (`@inventory/client/Api`): a write's `lastAnswered`, a notice's `at` and the
 * 30 days it is kept from, the assistant's entry ids, the review's `savedAt`. On a clock nobody moved each of these is
 * 0: two entries the assistant adds then share an id, and a read that leaves after a write's answer leaves at the same
 * time unless the test adjusts between them. Then nothing waits for real:
 *
 *     it.effect("…", Effect.fnUntraced(function* (): Effect.fn.Return<void> {
 *       const registry = yield* registryOnTestClock({ ...registryStart, writesRetried: true, endpoints })
 *       registry.mount(importView(importId))
 *       yield* settle
 *       yield* TestClock.adjust("480 millis") // a write's second try: 400 ms, and a fifth for the jitter
 *       yield* settle
 *     }))
 *
 * `registryOnTestClock` takes what `registryFor` takes and releases the timed registry and its runtimes in the
 * test's Effect scope. Where a test builds its registry in a plain function (a
 * `world`), take the time once and hand it in: `const time = yield* testTime`, then
 * `registryFor({ ...registryStart, time: O.some(time), endpoints })`. `registryFor` with `time: O.none()` (what
 * `registryStart` holds, so every caller that does not say otherwise) builds a live registry. Plain calls have
 * no Effect scope.
 *
 * `configureCatalog` is module-wide: the last registry built binds the catalog for the whole file. Each `registryFor`
 * binds it again, so a test that builds its own registry is on its own runtimes; a test that calls `configureCatalog`
 * itself after (`UploadOwner.test.ts`) puts `time` into its own runtimes too, with `onTestClock(layer)` or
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
 * take-up's claim is kept 500 ms (`claimKept`, `Draft.atoms.ts`).
 *
 * Letting async work finish without a real sleep: `yield* settle` gives every fiber already started its turns of the
 * scheduler with time standing still (an answer given, the turn `later` waits, the follower's next save), and
 * returns. It counts turns, not millis. A chain longer than its turns takes a second `settle`; an adjust returns once
 * the woken fibers have run, but what they leave to `later` needs a `settle` after it.
 *
 * What never follows the test's clock, because a library reads the wall clock there:
 *
 * - the registry's idle sweep (`idleTTL`, as the app's 400 ms): `setTimeout` and `Date.now()` in
 *   `effect/reactivity/AtomRegistry.ts` (`:681`, `:688`);
 * - `Atom.swr`'s freshness: `Date.now()` in `effect/reactivity/Atom.ts:2532`;
 * - `Atom.debounce`: `setTimeout` in `effect/reactivity/Atom.ts:2336`.
 *
 * A test that crosses one of these fakes the library's wall clock with vi for its own run: `yield* libraryClockFaked`
 * first, before the registry is built, then `yield* libraryTimePasses("400 millis")` where the library's time has to
 * pass (vi's fake `setTimeout`, `clearTimeout` and `Date`, never `shouldAdvanceTime`), with a comment naming the
 * library's line. Where that does not fit, the wait stays as it is and is named as a candidate exception, for
 * Benjamin. These helpers, `testTime`, `onTestClock`, `settle` and `answersAfter` are the client's
 * (`@inventory/client/TestWorld`, `packages/client/test/TestWorld.fixture.ts`): import them from there.
 *
 * The repository's `sayError` logger and `request` (`@inventory/client/Http`) run on separate runtimes.
 * The catalog fixture supplies its clock only to the runtimes it builds.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { unsafeAssert } from "@beep/unsafe-assert"

import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ItemFacets } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CatalogApiClient, CatalogBinding, CatalogClientShape } from "@inventory/catalog-web/Catalog"
import { CatalogClient, configureCatalog } from "@inventory/catalog-web/Catalog"
import { apiRuntime, forgetReads, provideApi } from "@inventory/client/Api"
import { makeApi } from "@inventory/client/ApiRuntime"
import { provideMember, provideWhoIsSignedInAsked } from "@inventory/client/MemberAtoms"
import { settle, testTime } from "@inventory/client/TestWorld"
import { Invariant } from "@inventory/kernel/Invariant"

declare const typedClient: CatalogApiClient
export type SaveAnswer = Effect.Success<ReturnType<typeof typedClient.imports.decide<"decoded-only">>>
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
        past: unused,
        changes: unused,
        beginUpload: unused,
        putChunk: unused,
        finishUpload: unused,
        discardUpload: unused,
        get: unused,
        table: unused,
        match: unused,
        suggest: unused,
        decide: unused,
        commit: unused,
        takeBack: unused,
        reopen: unused,
        remove: unused,
        ...endpoints.imports
      },
      items: { list: unused, page: unused, facets: unused, edit: unused, ...endpoints.items },
      assistant: { view: unused, ...endpoints.assistant }
    },
    "HttpApiClient endpoint methods quantify over responseMode and select conditional return types; these test stand-ins implement only the decoded response mode used by the catalog screens, and tests provide every endpoint they exercise."
  )
}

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
 * binds keeps that time (the test's, from `testTime`), and none does without it.
 */
export const registryStart = {
  idleTTL: O.none<number>(),
  signedIn: O.none<Parameters<typeof provideMember>[0]>(),
  asked: O.none<Parameters<typeof provideWhoIsSignedInAsked>[0]>(),
  writesRetried: false,
  time: O.none<Layer.Layer<never>>()
}

/** What `registryFor` is given. */
type RegistryInput = {
  readonly endpoints: EndpointStandIns
  readonly idleTTL: O.Option<number>
  readonly signedIn: O.Option<Parameters<typeof provideMember>[0]>
  /** True while who is signed in is being asked again, as the app reads it from its session. */
  readonly asked: O.Option<Parameters<typeof provideWhoIsSignedInAsked>[0]>
  /** Writes go through the app's own `callWrite`: a failure that may pass is sent again, as it is in the app. */
  readonly writesRetried: boolean
  /** The test's clock and scheduler (`testTime`), merged into every runtime; none, the live clock. */
  readonly time: O.Option<Layer.Layer<never>>
}

/** The live registry: every runtime on Effect's own clock. */
const liveRegistry = (options: {
  readonly input: RegistryInput
  readonly client: CatalogApiClient
}): AtomRegistry.AtomRegistry => {
  const { client, input } = options
  const run: CatalogBinding["call"] = (use) => use(client)
  const callWrite =
    input.writesRetried === true ? makeApi(ManagedRuntime.make(catalogLayer(client)), CatalogClient).callWrite : run
  const runtime = ManagedRuntime.make(Layer.empty)
  configureCatalog({
    call: run,
    callWrite,
    fork: (use) => runtime.runFork(use(client)),
    runtime,
    apiPrefix: "/api/v1",
    model: O.none()
  })
  return AtomRegistry.make({
    initialValues: [
      provideApi(catalogLayer(client)),
      ...O.toArray(O.map(input.signedIn, provideMember)),
      ...O.toArray(O.map(input.asked, provideWhoIsSignedInAsked))
    ],
    ...R.getSomes({ defaultIdleTTL: input.idleTTL })
  })
}

/**
 * The registry on `time`: the three runtimes `configureCatalog` binds and the atoms' API runtime, each with `time`
 * merged in. The API runtime is held as in `@inventory/client/TestWorld` so an answer a test gives before
 * anything is read is stamped on the test's clock.
 */
const timedRegistry = (options: {
  readonly input: Omit<RegistryInput, "time">
  readonly client: CatalogApiClient
  readonly time: Layer.Layer<never>
}): { readonly registry: AtomRegistry.AtomRegistry; readonly dispose: Effect.Effect<void> } => {
  const { client, input, time } = options
  // The calls are the app's own `makeApi`, over a runtime of the stand-in and the test's time.
  const apiCalls = ManagedRuntime.make(Layer.merge(catalogLayer(client), time))
  const api = makeApi(apiCalls, CatalogClient)
  const runtime = ManagedRuntime.make(time)
  const callWrite = input.writesRetried === true ? api.callWrite : api.call
  configureCatalog({
    call: api.call,
    callWrite,
    fork: api.fork,
    runtime,
    apiPrefix: "/api/v1",
    model: O.none()
  })
  const registry = AtomRegistry.make({
    initialValues: [
      provideApi(Layer.merge(catalogLayer(client), time)),
      ...O.toArray(O.map(input.signedIn, provideMember)),
      ...O.toArray(O.map(input.asked, provideWhoIsSignedInAsked))
    ],
    ...R.getSomes({ defaultIdleTTL: input.idleTTL })
  })
  const unmount = registry.mount(apiRuntime)
  return {
    registry,
    // Finish the interrupted calls' handlers while they can still reach the registry.
    dispose: runtime.disposeEffect.pipe(
      Effect.andThen(apiCalls.disposeEffect),
      Effect.andThen(settle),
      Effect.ensuring(
        Effect.sync(() => {
          // Queries normally keep a read when its screen unmounts. Clear those holds on page teardown.
          forgetReads()
          unmount()
          registry.dispose()
        })
      )
    )
  }
}

export const registryFor = (input: RegistryInput): AtomRegistry.AtomRegistry => {
  // The stand-in holds only the endpoints the test calls: the rest of the client is never reached.
  const client = catalogClientWith(input.endpoints)
  return O.match(input.time, {
    onNone: () => liveRegistry({ input, client }),
    onSome: (time) => timedRegistry({ input, client, time }).registry
  })
}

/** `registryFor` on the clock of the `it.effect` test that builds it: see this file's header. */
export const registryOnTestClock = Effect.fnUntraced(function* (
  input: Omit<RegistryInput, "time">
): Effect.fn.Return<AtomRegistry.AtomRegistry> {
  const time = yield* testTime
  // it.effect supplies the scope. Callers outside it retain the plain fixture's lifetime.
  const scope = yield* Effect.serviceOption(Scope.Scope)
  const { registry, dispose } = timedRegistry({
    input,
    client: catalogClientWith(input.endpoints),
    time
  })
  yield* O.match(scope, {
    onNone: () => Effect.void,
    onSome: (open) => Scope.addFinalizer(open, dispose)
  })
  return registry
})

/** A registry whose catalog client answers with `endpoints`, which lets an atom go the moment nobody reads it. */
export const registryWith = (endpoints: EndpointStandIns): AtomRegistry.AtomRegistry =>
  registryFor({ ...registryStart, endpoints })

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
    status: "open",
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
  kind: "csv",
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
