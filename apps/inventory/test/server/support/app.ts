/**
 * The app as the tests run it. Two storages: `TestDatabase`, a real D1 database in local workerd with the real
 * migrations (slow: name the file `*.slow.test.ts`), and the in-memory services in `inMemory`, for rules that live in
 * the handlers and middleware (fast). Settings come from a ConfigProvider, the same way the Worker gets them. Sign-in
 * is real on the D1 database (`TestAuth`, Better Auth on the same binding); in memory nobody is signed in to it
 * (`SignedOutAuth`), and the header identity names the actor.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Formatter from "effect/Formatter"
import { dual, flow, identity } from "effect/Function"
import * as Latch from "effect/Latch"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as DevTools from "effect/devtools/DevTools"
import type * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import type * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as Cookies from "effect/http/Cookies"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"
import type * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import type * as SqlClient from "effect/sql/SqlClient"
import * as TestConsole from "effect/testing/TestConsole"

import * as Domain from "@alchemy.run/domain"
import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"
import type { ModelHost } from "@alchemy.run/domain/Platform"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"
import type { D1 } from "@beep/d1/D1"
import { D1Binding } from "@beep/d1/D1"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { RequestValidationLive } from "@beep/locale/RequestValidationLayer"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
import { UnknownValue } from "@beep/schema/Wire"

import { OrganizationMirror } from "@inventory/access-domain/People/OrganizationMirror.port"
import { PeopleFoundingLive } from "@inventory/access-domain/People/PeopleFounding.rules"
import { HeaderIdentity, HeaderSessions, actingAs, directoryFollowing } from "@inventory/access-host/AccessTest"
import { withAuthReference } from "@inventory/access-host/AuthReference"
import { AccessLive, accessServices } from "@inventory/access-host/Host"
import { readerMiddleware } from "@inventory/access-host/ReaderMiddleware"
import type { ReaderPreferencesShape } from "@inventory/access-host/ReaderPreferences"
import { ReaderPreferences } from "@inventory/access-host/ReaderPreferences"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { signIn } from "@inventory/access-host/SignIn"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import {
  AssistantLogMemory,
  CatalogMemoryRef,
  ImportStoreMemory,
  SuggestionStoreMemory
} from "@inventory/catalog-domain/Catalog.memory"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import type { ConfirmPlanStoreShape } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { CutOffConfirmsNone } from "@inventory/catalog-domain/Confirm/CutOffConfirms.memory"
import { DraftRowsMemory, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import type { ImportBatchStoreShape } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import type { DraftWrite } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { TeamChannelWriterShape } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { TeamChannelSettingEmpty, TeamChannelWriter } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import type { HeldItemsShape } from "@inventory/catalog-domain/Item/HeldItems.port"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import { ItemOriginsNone } from "@inventory/catalog-domain/Item/ItemOrigins.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemsBeforeTheModel } from "@inventory/catalog-domain/Item/ItemsBeforeTheModel.port"
import { seedItems } from "@inventory/catalog-domain/Item/SeedItems.handler"
import { VersionedItemsMemory } from "@inventory/catalog-domain/Item/VersionedItems.memory"
import type { SeedTotals } from "@inventory/catalog-domain/Item/values/ItemBeforeTheModel.value"
import { suggestionPassMemory } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { ItemsBeforeTheModelD1 } from "@inventory/catalog-host/ItemsBeforeTheModelD1"
import { ModelAllowanceViaUsage } from "@inventory/catalog-host/ModelAllowance"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId } from "@inventory/kernel/Ids"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable, storageInBackground } from "@inventory/kernel/Storage"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { AccessStoresD1 } from "@inventory/model-app/AccessHost"
import { CatalogStoresD1 } from "@inventory/model-app/CatalogHost"
import { HostedModels, departureOn, modelsOn, processReceiptKey } from "@inventory/model-app/Models"

import worker from "../../../cloudflare.config.ts"
import type { Api } from "../../../src/api/v1/Api.contract.ts"
import { AddressLimit } from "../../../src/server/AddressLimit.service.ts"
import { Handlers } from "../../../src/server/App.handlers.ts"
import { McpItemsFromImports, makeApp, makeRoutes, servicesWith, toServe } from "../../../src/server/App.layer.ts"
import type { FoundingAccountsShape } from "../../../src/server/FoundingAccounts.service.ts"
import { FoundingAccounts } from "../../../src/server/FoundingAccounts.service.ts"
import { KnowledgeOverModel } from "../../../src/server/Knowledge.layer.ts"
import {
  HostedViewReader,
  ImportCommandsOverCatalog,
  MemberCommandsOverAccess,
  ModelAllowanceOverUsage,
  Models
} from "../../../src/server/Models.service.ts"
import * as Observability from "../../../src/server/Observability.layer.ts"
import { SameOriginLive } from "../../../src/server/SameOrigin.layer.ts"
import { devToolsSettings } from "../../../src/server/Settings.config.ts"
import { UsernameDirectoryMemory } from "../../../src/server/UsernameDirectory.layer.ts"

const migrations = new URL("../../../migrations/", import.meta.url)
// The two test organizations and their people: a seed, not a migration, so a production database starts empty.
const organizations = new URL("../../../seeds/organizations.sql", import.meta.url)

/** Settings as the tests see them: no AI key, the model id cloudflare.config.ts sets, a sign-in secret, and quiet logs. */
export const testSettings = {
  AI_MODEL: worker.worker.env.AI_MODEL.value,
  LOG_LEVEL: "Warn",
  BETTER_AUTH_SECRET: "a-test-secret-that-is-at-least-32-characters"
} as const

/** A ConfigProvider over plain values: what worker.main.ts builds from `env`, for a test. */
export const settingsLayer = (values: Record<string, string>) =>
  ConfigProvider.layer(ConfigProvider.fromUnknown(values))

/**
 * Connects the Node test runtime to DevTools when `EFFECT_DEVTOOLS_URL` is set. Point the variable at the
 * listening panel before running the server tests. Node can keep the connection open for the suite.
 */
export const DevToolsWhenAsked = Layer.unwrap(
  Effect.gen(function* () {
    // Read from the process environment itself: the app's own settings are the test's, not the shell's.
    const url = yield* devToolsSettings.parse(ConfigProvider.fromEnv())
    return O.match(url, { onNone: () => Layer.empty, onSome: (address) => DevTools.layer(address.href) })
  })
).pipe(Layer.orDie)

/**
 * A fresh D1 database (local workerd, nothing persisted) with every migration applied, in name order. One value,
 * so the SQL client, Better Auth (which takes the raw binding, `D1Binding`) and the seeding share the database one
 * layer build opens.
 */
export const TestDatabase = D1Test.layer(D1TestOptions.make({ migrations, seeds: [organizations] })).pipe(Layer.orDie)

/** Starting authentication settings for a fixture. */
export const authStart = { rateLimit: false, production: false }

/**
 * Better Auth on the test database, as the Worker builds it: no `waitUntil`, rate limits off unless asked for, and a
 * development build unless `production` says otherwise.
 */
const authOn = (input: {
  readonly options: { readonly rateLimit: boolean; readonly production: boolean }
  readonly database: typeof TestDatabase
}) =>
  Layer.unwrap(
    Effect.gen(function* () {
      return signIn({
        backgroundTasks: O.none(),
        database: yield* D1Binding,
        production: input.options.production,
        rateLimit: input.options.rateLimit,
        signInCodes: O.none(),
        // Served where a development build serves it: Better Auth's document beside the reference page.
        configureReference: input.options.production ? identity : withAuthReference
      })
    })
  ).pipe(Layer.provide(UsernameDirectoryMemory), Layer.provide(input.database))

/** Better Auth on the shared test database. */
export const TestAuth = (options: { readonly rateLimit: boolean; readonly production: boolean }) =>
  authOn({ options, database: TestDatabase })

/**
 * The network as a test sees it: every request the app sends (to the collector) is answered by `answer`, in Effect, and
 * nothing reaches a real service.
 */
export const standInHttp = (
  answer: (
    request: HttpClientRequest.HttpClientRequest
  ) => Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError>
): Layer.Layer<HttpClient.HttpClient> => Layer.succeed(HttpClient.HttpClient, HttpClient.make(answer))

/** A request that could not be sent at all, as fetch fails when nothing answers at the address. */
export const unreachable = (request: HttpClientRequest.HttpClientRequest) =>
  Effect.fail(
    new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({ request, description: "nothing answers in tests" })
    })
  )

/** No network: every request the app sends fails as unreachable. What a test that sends nothing out runs on. */
export const noNetwork = standInHttp(unreachable)

/** Sign-in for the in-memory app: nobody is ever signed in, and /api/auth/* is not there. A test double. */
export const SignedOutAuth = BetterAuthTest.signedOut

/**
 * The catalog's model stores, as their twins in memory: what a test that hosts the models gives them in
 * place of the D1 stores the Worker and `bun run dev` write.
 */
export const CatalogTwins = Layer.mergeAll(
  Layer.provideMerge(suggestionPassMemory, draftRowsMemory),
  Layer.provideMerge(HeldItemsMemory, itemRowsMemory),
  Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)
)

// Both test hosts stamp commands with the fixture's clock.
const clockedPlatform = Layer.unwrap(
  Effect.clockWith((clock) =>
    Effect.succeed(InMemoryPlatform.make({ now: () => clock.currentTimeMillisUnsafe() }).layer)
  )
)

/** The site's models on the fixture's D1, using the same projection adapters as the Worker. */
export const ModelsInMemory = Models.inMemoryOn({ platform: clockedPlatform, catalogStores: CatalogStoresD1 })

/** `ModelsInMemory` with the rows `DraftRows` writes kept by `draftStore`, a store of a test's own on the fixture's D1. */
export const modelsDrafting = <E, R>(draftStore: Layer.Layer<DraftStore, E, R>) =>
  Models.inMemoryOn({ platform: clockedPlatform, catalogStores: Layer.merge(CatalogStoresD1, draftStore) })

/** Use the app's own session and the model Worker's D1 membership projection for seed and sign-in checks. */
const modelsWithMemberRows = (platform: typeof clockedPlatform) =>
  Models.overHosted().pipe(
    Layer.provide(
      modelsOn({
        platform,
        sessions: SessionLookup.pipe(Layer.effect(SessionLookup)),
        catalogStores: CatalogStoresD1,
        accessStores: AccessStoresD1.pipe(Layer.provide(OrganizationMirror.none)),
        knowledgeStores: KnowledgeModelStoresMemory,
        receipts: processReceiptKey
      })
    )
  )

/** The seed `ModelsSeeding` holds for the test: set when that Layer is built, none before. */
const seeding = MutableRef.make(O.none<Effect.Effect<SeedTotals, StorageUnavailable>>())

/**
 * The site's models on the fixture's D1, as `ModelsInMemory`, with the seed of the items stored before the model at
 * hand (`seedNow`): what the model Worker's cron sends, which no endpoint of the site sends. Slow: name the file
 * `*.slow.test.ts`, and give it to `testAppOn`.
 */
export const ModelsSeeding = Layer.unwrap(
  Effect.clockWith((clock) => {
    const memory = InMemoryPlatform.make({ now: () => clock.currentTimeMillisUnsafe() })
    // Every delivery the seed queued has run: `ItemRows` has written each item it created.
    const quiet = Effect.yieldNow.pipe(Effect.andThen(memory.control.idle), Effect.repeat({ until: (idle) => idle }))
    const kept = Layer.effectDiscard(
      Effect.gen(function* () {
        const { catalog } = yield* HostedModels
        const before = yield* ItemsBeforeTheModel
        const seed = seedItems().pipe(
          Effect.provideContext(catalog),
          Effect.provideService(ItemsBeforeTheModel, before),
          Effect.tap(() => quiet)
        )
        yield* Effect.sync(() => MutableRef.set(seeding, O.some(seed)))
      })
    ).pipe(Layer.provide(ItemsBeforeTheModelD1))
    return Effect.succeed(
      Models.overHosted().pipe(
        Layer.merge(kept),
        Layer.provide(Models.hostedInMemory({ platform: memory.layer, catalogStores: CatalogStoresD1 }))
      )
    )
  })
)

/**
 * Runs the model Worker's seed once over the app `ModelsSeeding` built, and waits until `ItemRows` has written what it
 * created.
 *
 * @category programs
 */
export const seedNow: Effect.Effect<SeedTotals, StorageUnavailable> = Effect.suspend(() =>
  seeding.pipe(
    MutableRef.get,
    Effect.fromOption,
    Effect.mapError(() => Invariant.make({ message: "seedNow runs only in an app built with ModelsSeeding" })),
    Effect.orDie,
    Effect.flatten
  )
)

/** The whole app on a fresh test database, as the Worker composes it, with the header identity naming the actor. */
export const TestApp = makeApp({
  access: AccessLive,
  database: TestDatabase,
  identity: HeaderIdentity,
  auth: TestAuth({ ...authStart }),
  production: false,
  docs: false,
  http: noNetwork,
  limit: AddressLimit.open,
  models: ModelsInMemory,
  sessions: HeaderSessions
}).pipe(Layer.provideMerge(DevToolsWhenAsked), Layer.provide(settingsLayer(testSettings)))

/**
 * The audit trail the in-memory app starts with: one line per organization, so a count has something to count. SQL
 * itself is tested on D1.
 */
const seededLines = (at: DateTime.Utc): ReadonlyArray<Activity> =>
  A.map(["org_prairie", "org_northline"] as const, (org, index) =>
    Activity.make({
      id: ActivityId.make(`00000000-0000-4000-8000-00000000000${index}`),
      organizationId: OrganizationId.make(org),
      actorId: MemberId.make(org === "org_prairie" ? "mem_dana" : "mem_elena"),
      actorName: "Seeded",
      action: "UploadedAFile",
      detail: "items.csv: 13 rows staged, nothing imported yet",
      agent: O.none(),
      createdAt: at
    })
  )

/**
 * The access context in memory, acting as `member` whatever a header says: its ports on the in-memory twins and the
 * session answer over them.
 */
const InMemoryAccess = (member: Member) =>
  accessServices({ production: false }).pipe(
    Layer.provideMerge(
      Layer.sync(ReaderPreferences, () => {
        const read: ReaderPreferencesShape["read"] = Effect.fn("ReaderPreferences.read")(() => Effect.succeedNone)
        const save: ReaderPreferencesShape["save"] = Effect.fn("ReaderPreferences.save")(() => Effect.void)
        return ReaderPreferences.of({ read, save })
      })
    ),
    Layer.provideMerge(
      DateTime.now.pipe(
        Effect.map((at) => actingAs({ member, lines: seededLines(at) })),
        Layer.unwrap
      )
    )
  )

/**
 * The app's models in memory for the in-memory app, with the allowance's gateway through them and the header session
 * lookup in front, over the in-memory access context's directory.
 */
const InMemoryModels = ModelAllowanceOverUsage.pipe(
  Layer.provideMerge(Models.inMemoryOn({ platform: clockedPlatform, catalogStores: CatalogTwins })),
  Layer.provideMerge(HeaderSessions),
  // The models build their stores in a memo map of their own, which only reuses what stands outside it: built here
  // first, the twins the models write are the ones `ImportCommandsOverCatalog` reads and stages a confirm's plan in.
  Layer.provide(CatalogTwins)
)

/** The catalog's stores in memory, on one state of their own. */
const InMemoryStores = Layer.mergeAll(ImportStoreMemory, SuggestionStoreMemory, AssistantLogMemory).pipe(
  // Merged, so a test can land a write no handler makes (`decisionLanded`) in the twins the handlers read.
  Layer.provideMerge(CatalogMemoryRef.layer)
)

/**
 * The catalog's stores for the in-memory app: its twins, on one state of their own. The model, the table assistant's
 * model and the allowance are the real adapters, on the test's model service and the in-memory models. Confirm, Take
 * back and Remove send their commands to the in-memory models as the Worker's do, over the same twins of the model's
 * rows. An upload here is not recorded in the model, so its confirm is refused unless the test records it there first
 * (`stagedInTheModel`).
 * The knowledge routes reach the in-memory knowledge model as the Worker's do.
 */
const InMemoryStorage = Layer.mergeAll(
  TeamChannelSettingEmpty,
  Layer.sync(TeamChannelWriter, () => {
    const setChannel: TeamChannelWriterShape["setChannel"] = () =>
      Effect.fail(StorageUnavailable.make({ during: "Write" }))
    const clearChannel: TeamChannelWriterShape["clearChannel"] = () =>
      Effect.fail(StorageUnavailable.make({ during: "Write" }))
    return TeamChannelWriter.of({ setChannel, clearChannel })
  }),
  InMemoryStores,
  PeopleFoundingLive.pipe(Layer.provide(MemberCommandsOverAccess)),
  McpItemsFromImports.pipe(Layer.provide(InMemoryStores)),
  KnowledgeOverModel,
  ImportCommandsOverCatalog.pipe(
    Layer.provide(VersionedItemsMemory),
    Layer.provide(Layer.mergeAll(InMemoryStores, CatalogTwins, ItemOriginsNone, CutOffConfirmsNone))
  ),
  // The rows the in-memory models write of a confirm, which the download of the rows not imported reads.
  Layer.effect(ImportResultStore, ImportResultStore).pipe(Layer.provide(CatalogTwins)),
  HostedViewReader,
  ModelAllowanceViaUsage
)

/**
 * The API's routes and middleware on in-memory storage, acting as `member`, with the given model layer: the fast
 * way to test a rule that lives in the HTTP layer (roles, payload validation, cross-site writes, headers).
 */
export const inMemoryAppLimited = <E, R>({
  ai,
  docs,
  http,
  limit,
  member,
  settings
}: {
  /** A test that exercises the address limit supplies its own counter. */
  readonly limit: Layer.Layer<AddressLimit>
  readonly member: Member
  readonly ai: Layer.Layer<OpenRouter, E, R>
  /** Mount the API reference page, as a development build does. */
  readonly docs: boolean
  /** How the app's requests out (to the collector) are answered. The caller supplies its network policy. */
  readonly http: Layer.Layer<HttpClient.HttpClient>
  /** The settings the app reads, as the Worker's `env` would give them. The caller supplies its starting settings. */
  readonly settings: Record<string, string>
}) => {
  const access = InMemoryAccess(member)
  const models = InMemoryModels.pipe(Layer.provide(access))
  const foundingAccounts = Layer.sync(FoundingAccounts, () => {
    const canFound: FoundingAccountsShape["canFound"] = () => Effect.succeed(false)
    const storedFounding: FoundingAccountsShape["storedFounding"] = () => Effect.succeedNone
    return FoundingAccounts.of({ canFound, storedFounding })
  })
  return makeRoutes({ development: false, docs, identity: HeaderIdentity, limit }).pipe(
    Layer.provide(foundingAccounts),
    Layer.provide(http),
    Layer.provide(InMemoryStorage.pipe(Layer.provide(Layer.mergeAll(access, ai, models)))),
    Layer.provide(models),
    Layer.provide(access),
    Layer.provide(SignedOutAuth),
    Layer.provide(ai),
    Layer.provide(HttpServer.layerServices),
    // Endpoint handlers capture their build context. Install logging on the serving runtime so the
    // request can supply its own OTLP logger when the handler runs.
    Layer.merge(Observability.layer({ production: false })),
    Layer.provideMerge(DevToolsWhenAsked),
    Layer.provide(settingsLayer(settings))
  )
}

/** `inMemoryAppLimited` with no limit: what every test that is not about the coarse limit runs on. */
export const inMemoryApp = <E, R>(options: {
  readonly member: Member
  readonly ai: Layer.Layer<OpenRouter, E, R>
  readonly docs: boolean
  readonly http: Layer.Layer<HttpClient.HttpClient>
  readonly settings: Record<string, string>
}) => inMemoryAppLimited({ ...options, limit: AddressLimit.open })

/** The handlers behind the middleware every test app puts in front of them, the same as the app's own. */
const guardedHandlers = Handlers.pipe(
  Layer.provideMerge(HeaderIdentity),
  Layer.provideMerge(readerMiddleware({ development: false })),
  Layer.provideMerge(SameOriginLive),
  Layer.provideMerge(RequestValidationLive),
  Layer.provideMerge(HttpApiMiddleware.layerProblemDetails({ includeDetails: true }))
)

/** The handlers and every middleware they declare, on in-memory storage, for `HttpApiTest.groups` (a typed client). */
export const inMemoryHandlers = <E, R>({
  ai,
  member
}: {
  readonly member: Member
  readonly ai: Layer.Layer<OpenRouter, E, R>
}) => {
  const access = InMemoryAccess(member)
  const models = InMemoryModels.pipe(Layer.provide(access))
  return guardedHandlers.pipe(
    // Merged, so a test reads what the twins store (`storedItems`) beside what the routes answer.
    Layer.provideMerge(InMemoryStorage.pipe(Layer.provide(Layer.mergeAll(access, ai, models)))),
    Layer.provideMerge(models),
    Layer.provideMerge(access),
    Layer.provide(SignedOutAuth),
    Layer.provide(ai),
    Layer.provideMerge(HttpServer.layerServices),
    // Merged, so a test gives the model's review what it compares an import with (`stagedInTheModel`).
    Layer.provideMerge(DraftRowsMemory.layer)
  )
}

const acting = MutableRef.make<MemberId>(MemberId.make("mem_dana"))

/**
 * Runs a request of the typed client (`HttpApiTest.groups`) as a seeded member ("mem_tom"), on `testAppWith`. The
 * identity middleware resolves the member through `Members`, and there `Members` looks up whoever was named last in
 * the real `member` table (`directoryFollowing`), so one database can be used by several people in one test. Tests in a file run in turn.
 */
export const as =
  (memberId: string) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.flatMap(
      Effect.sync(() => MutableRef.set(acting, MemberId.make(memberId))),
      () => effect
    )

/** What a stand-in store may build on: the real store, or the test database itself (a store of its own on it). */
type StoreNeeds = ImportStore | D1 | D1Client.D1Client | SqlClient.SqlClient

/** What the handlers are built with: the model service, a stand-in around the import store, and the app's models. */
interface HandlersOptions<E, R, ME, MR, AE, AR> {
  readonly ai: Layer.Layer<OpenRouter, E, R>
  /** The real import store, or a stand-in around it or built of its own on the test database. */
  readonly around: O.Option<Layer.Layer<ImportStore, never, StoreNeeds>>
  /** Where the app's models run: `ModelsInMemory` unless a test hosts them on a platform or stores of its own. */
  readonly models: Layer.Layer<Models, ME, MR>
  /** Better Auth provided to access adapters and handlers. */
  readonly auth: Layer.Layer<BetterAuth, AE, AR>
}

/** The handlers on a fresh test database, with the real services, the given model and the given models. */
const handlersOn = <E, R, ME, MR, AE, AR>({ ai, around, auth, models }: HandlersOptions<E, R, ME, MR, AE, AR>) => {
  // The usage model in memory reads its session the way the header identity does: whoever `as` named last.
  const services = servicesWith({
    access: AccessLive,
    ai,
    production: false,
    models,
    sessions: HeaderSessions.pipe(Layer.provide(directoryFollowing(() => MutableRef.get(acting))))
  })
  return guardedHandlers.pipe(
    // The header identity looks up whoever `as` named last, in the real `member` table.
    Layer.provide(directoryFollowing(() => MutableRef.get(acting))),
    Layer.provideMerge(
      O.match(around, {
        onNone: () => services,
        onSome: (around) => around.pipe(Layer.provideMerge(services))
      })
    ),
    Layer.provideMerge(auth),
    Layer.provideMerge(TestDatabase),
    Layer.provideMerge(HttpServer.layerServices),
    Layer.provide(settingsLayer(testSettings))
  )
}

/** No AI key: the state the app must be complete in. */
export const noAi = OpenRouterTest.off("NoKey", ModelId.make(testSettings.AI_MODEL))

/**
 * The handlers on a fresh test database with the real services and the given model (none, unless the test scripts
 * one), for the typed client (`HttpApiTest.groups`). Use `as(memberId)` on each call. Slow: name the file
 * `*.slow.test.ts`.
 */
export const testAppWith = <E, R>(ai: Layer.Layer<OpenRouter, E, R>) =>
  handlersOn({ ai, around: O.none(), auth: TestAuth(authStart), models: ModelsInMemory })

/** The typed-client app with no AI key: the state the app must be complete in. */
export const TypedApp = testAppWith(noAi)

/**
 * The typed-client app backed by real Better Auth (`TestAuth`) on the shared test database so session-scoped access
 * writes (`people.setRole`) run against real signed-in sessions. Slow: name the file `*.slow.test.ts`.
 */
export const SignedInTypedApp = handlersOn({
  ai: noAi,
  around: O.none(),
  auth: TestAuth(authStart),
  models: ModelsInMemory
})

/**
 * `TypedApp` with the app's models on a platform or stores a test gives: a memory host whose deliveries the test
 * holds (`heldStores`), or a store that fails when the test says. Slow: name the file `*.slow.test.ts`.
 */
export const testAppOn = <ME, MR>(models: Layer.Layer<Models, ME, MR>) =>
  handlersOn({ ai: noAi, around: O.none(), auth: TestAuth(authStart), models })

/**
 * `testAppOn` with a model `ai` stands for, a feature that asks one, or a stand-in `around` the import store, as
 * `testAppAround` takes it. Slow, as `testAppOn`.
 */
export const testAppWithOn = <E, R, ME, MR>(options: Omit<HandlersOptions<E, R, ME, MR, never, never>, "auth">) =>
  handlersOn({ ...options, auth: TestAuth(authStart) })

/** Keep the real store and let a test hold a read or a write across a model command. */
export const aroundWrites = (wrap: {
  readonly find?: (next: ImportStoreShape["find"]) => ImportStoreShape["find"]
  readonly commit: (next: ImportStoreShape["commit"]) => ImportStoreShape["commit"]
  readonly takeBack: (next: ImportStoreShape["takeBack"]) => ImportStoreShape["takeBack"]
}) =>
  Layer.effect(
    ImportStore,
    Effect.gen(function* () {
      const inner = yield* ImportStore
      const commit: ImportStoreShape["commit"] = wrap.commit(inner.commit)
      const startedUpload: ImportStoreShape["startedUpload"] = inner.startedUpload
      const beginUpload: ImportStoreShape["beginUpload"] = inner.beginUpload
      const findUpload: ImportStoreShape["findUpload"] = inner.findUpload
      const putChunk: ImportStoreShape["putChunk"] = inner.putChunk
      const uploadChunks: ImportStoreShape["uploadChunks"] = inner.uploadChunks
      const finishUpload: ImportStoreShape["finishUpload"] = inner.finishUpload
      const discardUpload: ImportStoreShape["discardUpload"] = inner.discardUpload
      const find: ImportStoreShape["find"] = P.isUndefined(wrap.find) ? inner.find : wrap.find(inner.find)
      const listOpen: ImportStoreShape["listOpen"] = inner.listOpen
      const listPast: ImportStoreShape["listPast"] = inner.listPast
      const remove: ImportStoreShape["remove"] = inner.remove
      const decisions: ImportStoreShape["decisions"] = inner.decisions
      const choices: ImportStoreShape["choices"] = inner.choices
      const createdRows: ImportStoreShape["createdRows"] = inner.createdRows
      const reopen: ImportStoreShape["reopen"] = inner.reopen
      const table: ImportStoreShape["table"] = inner.table
      const storedAmong: ImportStoreShape["storedAmong"] = inner.storedAmong
      const fixed: ImportStoreShape["fixed"] = inner.fixed
      const takeBack: ImportStoreShape["takeBack"] = wrap.takeBack(inner.takeBack)
      const confirmFailed: ImportStoreShape["confirmFailed"] = inner.confirmFailed
      const failed: ImportStoreShape["failed"] = inner.failed
      const history: ImportStoreShape["history"] = inner.history
      const takeBackState: ImportStoreShape["takeBackState"] = inner.takeBackState
      const takeBackCounts: ImportStoreShape["takeBackCounts"] = inner.takeBackCounts
      const outcomes: ImportStoreShape["outcomes"] = inner.outcomes
      const items: ImportStoreShape["items"] = inner.items
      const recordDownload: ImportStoreShape["recordDownload"] = inner.recordDownload
      return ImportStore.of({
        recordDownload,
        startedUpload,
        beginUpload,
        findUpload,
        putChunk,
        uploadChunks,
        finishUpload,
        discardUpload,
        find,
        listOpen,
        listPast,
        remove,
        decisions,
        choices,
        createdRows,
        reopen,
        table,
        storedAmong,
        fixed,
        takeBack,
        confirmFailed,
        failed,
        history,
        takeBackState,
        takeBackCounts,
        outcomes,
        items,
        commit
      })
    })
  )

/**
 * `TypedApp` with a stand-in around the real import store, or a store of its own built on the test database (the real
 * D1 store over a D1 whose batches a test can step into): a test that puts another person's request between the
 * moment a handler or a store has read an import and the moment the store writes. Slow: name the file
 * `*.slow.test.ts`.
 */
export const testAppAround = (around: Layer.Layer<ImportStore, never, StoreNeeds>) =>
  testAppWithOn({ ai: noAi, around: O.some(around), models: ModelsInMemory })

/**
 * `ModelsInMemory` on `catalogStores`, with the list of an organization's records written as each view applies an
 * event, as `bun run dev` and the model Worker write it. `remember` stands around that write, so a test can make it
 * slow. It cannot make it fail: this platform delivers nothing more once one delivery died.
 */
export const modelsRemembering = <E, R>({
  catalogStores,
  remember
}: {
  readonly catalogStores: Layer.Layer<Layer.Success<typeof CatalogStoresD1>, E, R>
  readonly remember: (next: OrganizationRecordsShape["remember"]) => OrganizationRecordsShape["remember"]
}) =>
  Layer.unwrap(
    departureOn({ trial: () => O.none(), history: O.none() }).pipe(
      Effect.map((departure) =>
        Models.inMemoryOn({
          platform: clockedPlatform,
          catalogStores,
          departure: Struct.assign(departure, {
            records: Struct.assign(departure.records, { remember: remember(departure.records.remember) })
          })
        })
      )
    )
  )

/** The confirm plans of the store beneath, each read of one plan made once `before` has ended. */
const plansReadAfter = (before: Effect.Effect<unknown>) =>
  Layer.effect(
    ConfirmPlanStore,
    Effect.gen(function* () {
      const real = yield* ConfirmPlanStore
      const get: ConfirmPlanStoreShape["get"] = Effect.fn("ConfirmPlanStore.get")(
        (key: Parameters<ConfirmPlanStoreShape["get"]>[0]) => Effect.andThen(before, real.get(key))
      )
      const stage: ConfirmPlanStoreShape["stage"] = real.stage
      const unwritten: ConfirmPlanStoreShape["unwritten"] = real.unwritten
      const expired: ConfirmPlanStoreShape["expired"] = real.expired
      const keepAccepted: ConfirmPlanStoreShape["keepAccepted"] = real.keepAccepted
      const removeExpired: ConfirmPlanStoreShape["removeExpired"] = real.removeExpired
      return ConfirmPlanStore.of({ stage, get, unwritten, expired, keepAccepted, removeExpired })
    })
  )

/**
 * The app's models on the fixture's D1 and clock, with three of their projections' writes behind gates the test shuts
 * and opens: `DraftRows`' (`draftRows`), the model's own record of a confirm (`batchesConfirmed`) and the counts
 * `ImportBatches` writes once a confirm's items are written (`batchesWritten`). Shut, a command is recorded and what
 * the projection writes of it waits until the test opens the gate again, so the rows are behind the record for as long
 * as the test says. `failWritten(n)` makes the next `n`
 * writes of those counts die before they are written, as a D1 that refuses a batch would. `failDraftAfter(n)` makes
 * the next `n` writes of `DraftRows` die once they are written, as a host that loses the answer of a batch D1 took
 * would, so the host hands the batch again. `groupRows` holds only `DraftRows`' batches that carry an act on a group's
 * rows (`GroupDecided`, in the group's stream); `draftWrites` counts every write `DraftRows` asked for. Everything else is
 * delivered as `ModelsInMemory` delivers it. A take-back signals `readingItems` on reaching its first read and waits
 * at `takeBackRead` before reading the items to restore or remove. Shut, `itemWriter` holds the walks that write a
 * confirm's items, or take them back, where they read the confirm's plan: the import is confirmed and none of its
 * items is written in the model. `catalogStores` is the gated stores by themselves,
 * for models a test hosts its own way. Each call makes new gates, open.
 */
export const heldStores = () => {
  const draftRows = Latch.makeUnsafe(true)
  const groupRows = Latch.makeUnsafe(true)
  const batchesConfirmed = Latch.makeUnsafe(true)
  const batchesWritten = Latch.makeUnsafe(true)
  const readingItems = Latch.makeUnsafe(false)
  const takeBackRead = Latch.makeUnsafe(true)
  const itemWriter = Latch.makeUnsafe(true)
  const failures = MutableRef.make(0)
  const lostAnswers = MutableRef.make(0)
  const asked = MutableRef.make(0)
  const gatedDraftRows = Layer.effect(
    DraftStore,
    Effect.gen(function* () {
      const real = yield* DraftStore
      const organizationOf: DraftStoreShape["organizationOf"] = real.organizationOf
      const mySteps: DraftStoreShape["mySteps"] = real.mySteps
      const undoLevel: DraftStoreShape["undoLevel"] = real.undoLevel
      const facts: DraftStoreShape["facts"] = real.facts
      const compared: DraftStoreShape["compared"] = real.compared
      const stored: DraftStoreShape["stored"] = real.stored
      const read: DraftStoreShape["read"] = real.read
      // A batch that holds an act on a group's rows (a write whose place is in the group's stream) waits for
      // `groupRows`, whole: the projection worked out each write's place from the batch as it was handed.
      const inOrder = (writes: ReadonlyArray<DraftWrite>): Effect.Effect<void, StorageUnavailable> =>
        A.some(writes, (one) => Str.startsWith("Group/")(one.place.stream))
          ? Effect.andThen(groupRows.await, real.write(writes))
          : real.write(writes)
      const write: DraftStoreShape["write"] = (writes) =>
        Effect.andThen(
          draftRows.await,
          Effect.sync(() => MutableRef.set(asked, MutableRef.get(asked) + 1)).pipe(
            Effect.andThen(inOrder(writes)),
            Effect.andThen(
              Effect.suspend(() => {
                const left = MutableRef.get(lostAnswers)
                if (left === 0) return Effect.void
                MutableRef.set(lostAnswers, left - 1)
                return Effect.die(Invariant.make({ message: "The test's host lost the answer of a batch D1 wrote" }))
              })
            )
          )
        )
      const dropExpiredUpload: DraftStoreShape["dropExpiredUpload"] = real.dropExpiredUpload
      return DraftStore.of({
        organizationOf,
        mySteps,
        undoLevel,
        facts,
        compared,
        stored,
        read,
        write,
        dropExpiredUpload
      })
    })
  )
  const gatedBatches = Layer.effect(
    ImportBatchStore,
    Effect.gen(function* () {
      const real = yield* ImportBatchStore
      const staged: ImportBatchStoreShape["staged"] = real.staged
      const confirmed: ImportBatchStoreShape["confirmed"] = (write) =>
        Effect.andThen(batchesConfirmed.await, real.confirmed(write))
      const tookBack: ImportBatchStoreShape["tookBack"] = real.tookBack
      const walked: ImportBatchStoreShape["walked"] = real.walked
      const written: ImportBatchStoreShape["written"] = (write) =>
        Effect.andThen(
          batchesWritten.await,
          Effect.suspend(() => {
            const left = MutableRef.get(failures)
            if (left === 0) return real.written(write)
            MutableRef.set(failures, left - 1)
            return Effect.die(Invariant.make({ message: "The test's D1 refused the batch of a confirm's counts" }))
          })
        )
      return ImportBatchStore.of({ staged, confirmed, written, tookBack, walked })
    })
  )
  const gatedItems = Layer.effect(
    HeldItems,
    Effect.gen(function* () {
      const real = yield* HeldItems
      const ofImport: HeldItemsShape["ofImport"] = Effect.fn("HeldItems.ofImport")(
        (key: Parameters<HeldItemsShape["ofImport"]>[0]) =>
          readingItems.open.pipe(Effect.andThen(takeBackRead.await), Effect.andThen(real.ofImport(key)))
      )
      return HeldItems.of({ ofImport })
    })
  )
  const gated = Layer.mergeAll(gatedDraftRows, gatedBatches, gatedItems, plansReadAfter(itemWriter.await)).pipe(
    Layer.provide(CatalogStoresD1)
  )
  const catalogStores = Layer.merge(CatalogStoresD1, gated)
  const failWritten = (n: number): Effect.Effect<void> => Effect.sync(() => MutableRef.set(failures, n))
  const failDraftAfter = (n: number): Effect.Effect<void> => Effect.sync(() => MutableRef.set(lostAnswers, n))
  const draftWrites: Effect.Effect<number> = Effect.sync(() => MutableRef.get(asked))
  return {
    models: Models.inMemoryOn({ platform: clockedPlatform, catalogStores }),
    catalogStores,
    draftRows,
    groupRows,
    batchesConfirmed,
    batchesWritten,
    readingItems,
    takeBackRead,
    itemWriter,
    failWritten,
    failDraftAfter,
    draftWrites
  }
}

/**
 * The app's models on the fixture's D1 and clock, whose host loses answers of the item writer's: the `nth` command
 * sent to an item is carried out and its answer never comes back, the first `times` times it is sent, so the step that
 * sent it fails and is run again. `sent` reads the id of every command sent to an item so far, in order, and
 * `resent` the ids of each time the lost command was sent. `planReads` is how often a confirm's plan was read: the item
 * writer reads it at the start of every run, outside its recorded steps. Each call counts from nothing.
 */
export const losingAnItemsAnswer = ({ nth, times }: { readonly nth: number; readonly times: number }) => {
  const ids = MutableRef.make<ReadonlyArray<string>>([])
  const ofTheLost = () => {
    const all = MutableRef.get(ids)
    const lost = A.get(all, nth - 1)
    return A.filter(all, (id) => O.contains(lost, id))
  }
  const losing = (base: ModelHost): ModelHost => ({
    ...base,
    aggregate: (definition, kit) =>
      base.aggregate(definition, kit).pipe(
        Effect.map((store) => ({
          ...store,
          send: (id, command, meta) => {
            const answered = store.send(id, command, meta)
            if (definition.aggregateName !== "Item") return answered
            return Effect.suspend(() => {
              MutableRef.update(ids, A.append(meta.commandId))
              const tries = ofTheLost()
              if (!A.contains(tries, meta.commandId) || tries.length > times) return answered
              const lost = Effect.fail(StorageUnavailable.make({ during: "Write" }))
              return answered.pipe(Effect.andThen(lost), storageInBackground)
            })
          }
        }))
      )
  })
  const platform = Domain.Platform.pipe(
    Effect.map((base) => Domain.Platform.of({ ...base, model: flow(base.model, Effect.map(losing)) })),
    Layer.effect(Domain.Platform),
    Layer.provideMerge(clockedPlatform)
  )
  const sent: Effect.Effect<ReadonlyArray<string>> = Effect.sync(() => MutableRef.get(ids))
  const resent: Effect.Effect<ReadonlyArray<string>> = Effect.sync(ofTheLost)
  const reads = MutableRef.make(0)
  const countRead = Effect.sync(() => MutableRef.increment(reads))
  const countedPlans = plansReadAfter(countRead).pipe(Layer.provide(CatalogStoresD1))
  const planReads: Effect.Effect<number> = Effect.sync(() => MutableRef.get(reads))
  const catalogStores = Layer.merge(CatalogStoresD1, countedPlans)
  return { models: Models.inMemoryOn({ platform, catalogStores }), sent, resent, planReads }
}

/** The members provided by `TestFetch`. */
export interface TestFetchShape {
  /** Serves a request through the test app. */
  readonly handle: (request: Request) => Effect.Effect<Response>
}

/**
 * The app as the Worker serves it: security headers included. `dispose` runs when the test block ends. The app runs in
 * a runtime of its own (`HttpRouter.toWebHandler`), so it is handed the console of the test that builds it: under
 * `it.effect` and `layer(...)` that is `TestConsole`, and the app's logs are read there (`loggedSince`) instead of
 * printed. Merged, not only provided: the HTTP layer writes its own lines (a response sent, a failure reported) from
 * the request's fiber, which runs in what the app's layer makes.
 */
export class TestFetch extends Context.Service<TestFetch, TestFetchShape>()(
  "@inventory/app/test/server/support/app/TestFetch"
) {
  static readonly layer = <E>(app: Layer.Layer<never, E, HttpRouter.HttpRouter>) =>
    Layer.effect(
      TestFetch,
      Effect.gen(function* () {
        const console = yield* Console.Console
        const running = yield* Effect.acquireRelease(
          Effect.sync(() => toServe(app.pipe(Layer.provideMerge(Layer.succeed(Console.Console, console))))),
          (running) => running.dispose
        )
        const handle: TestFetchShape["handle"] = running.serve
        return TestFetch.of({ handle })
      })
    )
}

/** How many lines the test's console holds now: the mark `loggedSince` reads from, since a `layer(...)` block shares one. */
export const logMark: Effect.Effect<number> = Effect.map(TestConsole.logLines, A.length)

/**
 * What was logged since `mark`, as one text: each value the console was given, a line each. A log line of the default
 * format is several values (its heading, the message, each annotation), so a test reads the text, not the count.
 */
export const loggedSince = (mark: number): Effect.Effect<string> =>
  Effect.map(TestConsole.logLines, (lines) =>
    A.join(
      A.map(A.drop(lines, mark), (line) => (P.isString(line) ? line : Formatter.format(line))),
      "\n"
    )
  )

/** A response's body as text: the platform's promise, taken in. */
export const textOf = (response: Response): Effect.Effect<string> => Effect.promise(() => response.text())

/** A body's text as JSON, or the text itself when it is not JSON. */
const jsonOrText = (text: string): Effect.Effect<unknown> =>
  UnknownValue.FromJson.decodeUnknownEffect(text).pipe(Effect.orElseSucceed(() => text))

/** A response's body as JSON, or its text when it is not JSON. */
export const jsonOf = (response: Response): Effect.Effect<unknown> => Effect.flatMap(textOf(response), jsonOrText)

/** A response's body as text, and as JSON when it is JSON: its text when it is not, nothing when it is empty. */
const answerOf = (response: Response): Effect.Effect<{ readonly text: string; readonly json: unknown }> =>
  Effect.flatMap(textOf(response), (text) =>
    Str.isEmpty(text)
      ? Effect.succeed({ text, json: undefined })
      : Effect.map(jsonOrText(text), (json) => ({ text, json }))
  )

/**
 * What a request hands the platform after its answer, started at once as `waitUntil` starts it, and kept in `pending`
 * to be waited for by `settled`.
 */
export const afterAnswerInto =
  (pending: Array<Fiber.Fiber<void>>) =>
  (work: Effect.Effect<void>): Effect.Effect<void> =>
    work.pipe(
      Effect.forkDetach,
      Effect.map((fiber) => {
        pending.push(fiber)
      })
    )

/** The address the tests send to. Its origin is the app's own. */
export const testOrigin = "http://localhost:5320"

/**
 * Waits for everything a request handed on after its answer. Each piece is already running, so nothing is started
 * here: they are only waited for, all of them at once, and a failed one fails the test.
 */
export const settled = (pending: ReadonlyArray<Fiber.Fiber<void>>): Effect.Effect<void> =>
  Effect.asVoid(Fiber.joinAll(pending))

interface TestResponse {
  readonly status: number
  readonly headers: Headers
  readonly json: Effect.Success<ReturnType<typeof UnknownValue.FromJson.decodeUnknownEffect>>
  readonly text: string
}

/** The typed HTTP client obtained from the app's handler fixtures. */
export type TestClient = HttpApiClient.ForApi<typeof Api>

/** The handler fixture services a test client needs for the selected groups. */
export type TestApiNeeds<Group extends keyof typeof Api.groups> = Effect.Services<
  ReturnType<
    typeof HttpApiTest.groups<
      (typeof Api)["identifier"],
      (typeof Api.groups)[keyof typeof Api.groups],
      ReadonlyArray<Group>
    >
  >
>

/**
 * Sends one request to the app the way a browser or curl would, as the member named by `actingAs` (the demo
 * identity header), and reads back the status, the headers and the JSON body.
 */
export const send = Effect.fn("test.send")(function* (options: {
  readonly path: string
  readonly method: string
  readonly actingAs: O.Option<string>
  readonly body: O.Option<unknown>
  readonly headers: Record<string, string>
}): Effect.fn.Return<TestResponse, never, TestFetch> {
  const { handle } = yield* TestFetch
  const body = yield* options.body.pipe(
    O.map((value) => Effect.orDie(UnknownValue.FromJson.encodeEffect(value))),
    Effect.transposeOption
  )
  const headers = new Headers({
    ...options.headers,
    ...R.getSomes({ "x-acting-as": options.actingAs, "content-type": O.as(body, "application/json") })
  })
  const response = yield* handle(
    new Request(`${testOrigin}${options.path}`, {
      method: options.method,
      headers,
      ...R.getSomes({ body })
    })
  )
  const { text, json } = yield* answerOf(response)
  return { status: response.status, headers: response.headers, json, text }
})

/** The local test accounts, written into the test database the way `bun run dev` writes them. */
const credentialsSeed = D1Test.seed(new URL("../../../seeds/accounts.sql", import.meta.url)).pipe(Layer.orDie)
const accountsSeed = D1Test.seed(new URL("../../../seeds/local-memberships.sql", import.meta.url)).pipe(
  Layer.provide(credentialsSeed),
  Layer.orDie
)

/** Local test accounts on the default database. */
export const SeededAccounts = accountsSeed.pipe(Layer.provide(TestDatabase))

/** Starting sign-in app settings for a fixture. */
export const signInStart = {
  settings: {},
  memberRowsD1: O.none<typeof clockedPlatform>(),
  production: false,
  limit: AddressLimit.open,
  docs: false
}

/**
 * Sign-in end to end: the app exactly as the Worker builds it (the session identity, Better Auth's routes beside the
 * HttpApi), on a fresh test database with the test accounts, rate limits on, the breach check off unless the settings
 * turn it on, and a development build unless `production` says otherwise.
 */
export const signInApp = (options: {
  /** Project the access model's events onto the same D1 database Better Auth uses. */
  readonly memberRowsD1: O.Option<typeof clockedPlatform>
  readonly settings: Record<string, string>
  readonly production: boolean
  /** The coarse limit's counter: none in `signInStart`; a test about the limit supplies its own. */
  readonly limit: Layer.Layer<AddressLimit>
  /** The API reference page at /api/v1/docs, as a development build mounts it: off in `signInStart`. */
  readonly docs: boolean
}) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const services = yield* Effect.context<Layer.Success<typeof TestDatabase>>()
      const database = Layer.succeedContext(services)
      return TestFetch.layer(
        makeApp({
          access: AccessLive,
          database,
          identity: SessionIdentityLive,
          auth: authOn({ options: { ...authStart, rateLimit: true, production: options.production }, database }),
          production: options.production,
          docs: options.docs,
          http: noNetwork,
          limit: options.limit,
          models: O.match(options.memberRowsD1, { onNone: () => ModelsInMemory, onSome: modelsWithMemberRows }),
          sessions: SessionLookupLive
        }).pipe(Layer.provide(settingsLayer({ ...testSettings, PWNED_PASSWORD_CHECK: "false", ...options.settings })))
      )
    })
  ).pipe(
    // TestFetch starts its web handler asynchronously. Finish inserting users in the fixture's
    // own layer before any dependent seed can link member.userId, even before the first request.
    Layer.provide(O.match(options.memberRowsD1, { onNone: () => accountsSeed, onSome: () => credentialsSeed })),
    Layer.provideMerge(TestDatabase)
  )

interface BrowserRequest {
  // literal-case: HTTP method names.
  readonly method: "GET" | "POST" | "PUT" | "DELETE"
  readonly body: O.Option<unknown>
  readonly extra: Record<string, string>
}

/**
 * A browser answer's JSON read as `schema` writes it, so a test reads its fields typed and a field the server renamed
 * fails here. The values stay as they were sent (the schema's encoded side): a date is still its text.
 */
export const answerAs: {
  <Schema extends S.Top>(schema: Schema): (answer: BrowserAnswer) => Effect.Effect<Schema["Encoded"]>
  <Schema extends S.Top>(answer: BrowserAnswer, schema: Schema): Effect.Effect<Schema["Encoded"]>
} = dual(2, <Schema extends S.Top>(answer: BrowserAnswer, schema: Schema): Effect.Effect<Schema["Encoded"]> =>
  Effect.orDie(S.decodeUnknownEffect(S.toEncoded(schema))(answer.json))
)

export interface BrowserAnswer {
  readonly headers: Headers
  readonly status: number
  /** The answer's JSON, unread: a test decodes it with the schema of that answer. */
  readonly json: unknown
  readonly setCookie: O.Option<string>
}

const emailSignInPath = "/api/auth/sign-in/email"
const signInCredentials = (email: string) => ({ email, password: testAccountPassword })

/**
 * One browser on the app's own page: keeps the session cookie between requests and sends the headers such a page
 * sends (`Origin`, `Sec-Fetch-Site`), from its own address (`cf-connecting-ip`, which rate limits count by). An empty
 * header in `extra` leaves that header out. Answers are unknown: a test decodes each with the schema of that answer.
 */
export const browser = (address: string) => {
  const cookie = MutableRef.make(O.none<string>())
  const send: {
    (options: BrowserRequest): (path: string) => Effect.Effect<BrowserAnswer, never, TestFetch>
    (path: string, options: BrowserRequest): Effect.Effect<BrowserAnswer, never, TestFetch>
  } = dual(
    2,
    Effect.fn("browser.send")(function* (
      path: string,
      { method, body, extra }: BrowserRequest
    ): Effect.fn.Return<BrowserAnswer, never, TestFetch> {
      const { handle } = yield* TestFetch
      const headers: Record<string, string> = {
        origin: testOrigin,
        "sec-fetch-site": "same-origin",
        "cf-connecting-ip": address,
        ...R.getSomes({ cookie: MutableRef.get(cookie) }),
        ...R.getSomes({ "content-type": O.as(body, "application/json") }),
        ...extra
      }
      const payload = yield* body.pipe(
        O.map((value) => Effect.orDie(UnknownValue.FromJson.encodeEffect(value))),
        Effect.transposeOption
      )
      const response = yield* handle(
        new Request(`${testOrigin}${path}`, {
          method,
          headers: R.filter(headers, Str.isNonEmpty),
          ...R.getSomes({ body: payload })
        })
      )
      const setCookie = A.findLast(response.headers.getSetCookie(), (line) =>
        Str.includes("inventory.session_token=")(line)
      )
      MutableRef.set(
        cookie,
        setCookie.pipe(
          O.map((value) => A.headNonEmpty(Str.split(value, ";"))),
          O.orElse(() => MutableRef.get(cookie))
        )
      )
      const { json } = yield* answerOf(response)
      return { status: response.status, json, setCookie, headers: response.headers }
    })
  )
  return {
    send,
    /** The session cookie this browser holds, if it holds one. */
    cookie: (): O.Option<string> => MutableRef.get(cookie),
    signIn: (email: string) =>
      send(emailSignInPath, {
        method: "POST",
        body: O.some(signInCredentials(email)),
        extra: {}
      })
  }
}

/** Signs in a seeded test account over `BetterAuth.handle` and returns request headers carrying its session cookie. */
export const signInHeaders = Effect.fn("test.signInHeaders")(function* (
  email: string
): Effect.fn.Return<Headers, never, BetterAuth> {
  const auth = yield* BetterAuth
  const origin = "http://localhost"
  const body = yield* UnknownValue.FromJson.encodeEffect(signInCredentials(email)).pipe(Effect.orDie)
  const response = yield* Effect.orDie(
    auth.handle(
      new Request(new URL(emailSignInPath, origin), {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body
      })
    )
  )
  if (response.status !== 200) {
    return yield* Effect.die(
      Invariant.make({ message: `signInHeaders: expected status 200, received ${response.status}` })
    )
  }
  const cookie = Cookies.toCookieHeader(Cookies.fromSetCookie(response.headers.getSetCookie()))
  return new Headers({ cookie, origin })
})
