/**
 * Without the patch, Cloudflare providers cannot verify retained storage and recover missing resources by name.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertFailure, assertInstanceOf, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as D1 from "@alchemy.run/cloudflare/D1"
import * as Workers from "@alchemy.run/cloudflare/Workers"
import * as Credentials from "@distilled.cloud/cloudflare/Credentials"
import { Retry } from "@distilled.cloud/cloudflare/Retry"
import * as Alchemy from "alchemy"
import * as Apply from "alchemy/Apply"
import * as DeployRetry from "alchemy/DeployRetry"
import * as Plan from "alchemy/Plan"
import * as Provider from "alchemy/Provider"
import { noopSession } from "alchemy/Report"
import { Stack } from "alchemy/Stack"
import { Stage } from "alchemy/Stage"
import * as State from "alchemy/State"
import type { CreatedResourceState } from "alchemy/State/ResourceState"
import * as Platform from "alchemy/Util/PlatformServices"

const accountId = "10000000000000000000000000000000"
const databaseId = "10000000-0000-0000-0000-000000000001"
const replacementDatabaseId = "10000000-0000-0000-0000-000000000002"
const databaseName = "inventory-staging"
const workerName = "inventory-staging-model"
const workerId = "20000000000000000000000000000001"
const replacementWorkerId = "20000000000000000000000000000002"
const namespaceId = "30000000000000000000000000000001"
const replacementNamespaceId = "30000000000000000000000000000002"

const database = {
  databaseId,
  databaseName,
  accountId,
  jurisdiction: "default",
  migrationsDir: undefined,
  migrationsTable: undefined,
  migrationsHashes: {},
  importHashes: {},
  readReplication: undefined
} satisfies D1.Database["Attributes"]

const worker = {
  workerName,
  workerId,
  accountId,
  durableObjectNamespaces: { Island: namespaceId },
  namespace: undefined,
  logpush: undefined,
  url: undefined,
  urls: [],
  domain: undefined,
  tags: ["alchemy:do:island:Island"],
  routes: [],
  crons: []
} satisfies Workers.Worker["Attributes"]

const token = Redacted.make("synthetic-test-token")
const environment: typeof Cloudflare.CloudflareEnvironment.Service = Effect.succeed({
  type: "apiToken",
  apiToken: token,
  accountId,
  source: { type: "env" }
})
const stack: typeof Stack.Service = { stage: "staging", name: "inventory", resources: {}, bindings: {}, actions: {} }
const services = Layer.mergeAll(
  Layer.succeed(Cloudflare.CloudflareEnvironment, environment),
  Credentials.credentials({ apiToken: token, baseUrl: "https://cloudflare.invalid/client/v4" }),
  Layer.mock(Stack, stack),
  Layer.succeedContext(Context.make(Stage, "staging")),
  Layer.effect(Scope.Scope, Effect.scope),
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 404 })))
    )
  ),
  Layer.succeedContext(Context.make(Retry, DeployRetry.policy)),
  State.inMemoryState(),
  Platform.PlatformServices
)
const providers = Layer.effect(Cloudflare.Providers, Provider.collection([Workers.Worker])).pipe(
  Layer.provideMerge(Layer.mergeAll(D1.ProviderLive(), Workers.LiveWorkerProvider())),
  Layer.provideMerge(services)
)
const databaseProvider = Provider.Provider<D1.Database>(D1.Database.Type)
const workerProvider = Provider.Provider<Workers.Worker>(Workers.Worker.Type)

const dbPath = `/accounts/${accountId}/d1/database`
const scriptPath = `/accounts/${accountId}/workers/scripts`
const namespacesPath = `/accounts/${accountId}/workers/durable_objects/namespaces`
const workerSettingsPath = `${scriptPath}/${workerName}/settings`
const d1Read = `GET ${dbPath}/${databaseId}`
const workerRead = `GET ${workerSettingsPath}`
const workerList = `GET ${scriptPath}`
const namespaceList = `GET ${namespacesPath}`

const success = (result: unknown) =>
  Response.json({ success: true, result, errors: [], messages: [], result_info: { page: 1, total_pages: 1 } })
const missing = (code: number) =>
  Response.json({ success: false, result: null, errors: [{ code, message: "Missing" }], messages: [] }, { status: 404 })
const settings = (id: string) =>
  success({
    bindings: [{ type: "durable_object_namespace", name: "ISLAND", class_name: "Island", namespace_id: id }]
  })
const scopes = (id: string) => success([{ id, script: workerName, class: "Island", use_sqlite: true }])
const d1 = (uuid: string) => ({ uuid, name: databaseName, version: "production" })

const client = ({
  seen,
  replies
}: {
  readonly seen: Ref.Ref<ReadonlyArray<string>>
  readonly replies: Readonly<Record<string, (preceding: ReadonlyArray<string>) => Response>>
}) =>
  HttpClient.make((request) => {
    const route = `${request.method} ${Str.replace("/client/v4", "")(new URL(request.url).pathname)}`
    const reply = replies[route]
    return Ref.getAndUpdate(seen, (visits) => A.append(visits, route)).pipe(
      Effect.map((preceding) => {
        assertDefined(reply)
        return HttpClientResponse.fromWeb(request, reply(preceding))
      })
    )
  })

const reconcileDatabase = {
  id: "Database",
  fqn: "Database",
  instanceId: "retained-db",
  news: { name: databaseName },
  olds: { name: databaseName },
  output: database,
  bindings: [],
  session: noopSession,
  protected: true,
  retainPhysical: true
}

const priorWorker = ({
  logicalId,
  props,
  attributes,
  protect
}: {
  readonly logicalId: string
  readonly props: Workers.Worker["Props"]
  readonly attributes: Workers.Worker["Attributes"]
  readonly protect: boolean
}): CreatedResourceState => ({
  fqn: logicalId,
  logicalId,
  resourceType: Workers.Worker.Type,
  instanceId: logicalId,
  providerVersion: 0,
  status: "created",
  namespace: undefined,
  downstream: [],
  bindings: [],
  removalPolicy: protect ? "protect" : "destroy",
  props,
  attr: attributes
})

type TestServices = Layer.Success<typeof providers>

type TopologyRead = {
  readonly initial: ReadonlyArray<unknown>
  readonly later: ReadonlyArray<unknown>
}

type TopologyFixture = {
  readonly desired: ReadonlyArray<Workers.DurableObjectNamespaceWorkerBinding>
  readonly stored: Workers.Worker["Attributes"]["durableObjectNamespaces"]
  readonly settings: TopologyRead
  readonly registry: TopologyRead
}

const repeatedRead = (rows: ReadonlyArray<unknown>): TopologyRead => ({ initial: rows, later: rows })

const ownedBinding = { type: "durable_object_namespace", name: "ISLAND", className: "Island" } as const
const secondBinding = { ...ownedBinding, name: "SECOND", className: "Second" } as const
const secondNamespaceId = "30000000000000000000000000000009"
const foreignWorker = "shared-worker"
const foreignDispatchNamespace = "shared-dispatch"
const foreignBinding = {
  ...secondBinding,
  scriptName: foreignWorker,
  dispatchNamespace: foreignDispatchNamespace,
  environment: "stable",
  namespaceId: secondNamespaceId
}
const ownedBindingPayload = { name: ownedBinding.name, type: ownedBinding.type, class_name: ownedBinding.className }
const ownedSettings = { ...ownedBindingPayload, namespace_id: namespaceId }
const secondSettings = {
  name: secondBinding.name,
  type: secondBinding.type,
  class_name: secondBinding.className,
  namespace_id: secondNamespaceId
}
const foreignSettings = {
  ...secondSettings,
  script_name: foreignWorker,
  dispatch_namespace: foreignDispatchNamespace,
  environment: foreignBinding.environment
}
const ownedNamespace = { id: namespaceId, script: workerName, class: "Island" }
const sqliteNamespace = { ...ownedNamespace, use_sqlite: true }
const kvNamespace = { ...ownedNamespace, use_sqlite: false }
const secondNamespace = { id: secondNamespaceId, script: workerName, class: "Second", use_sqlite: true }
const foreignNamespace = {
  id: secondNamespaceId,
  script: foreignWorker,
  class: "Second",
  dispatch_namespace: foreignDispatchNamespace
}

const ownedTopology = {
  desired: [ownedBinding],
  stored: worker.durableObjectNamespaces,
  settings: repeatedRead([ownedSettings]),
  registry: repeatedRead([sqliteNamespace])
} satisfies TopologyFixture
const twoNamespaces = { Island: namespaceId, Second: secondNamespaceId }
const externalTopology = {
  desired: [ownedBinding, foreignBinding],
  stored: twoNamespaces,
  settings: repeatedRead([ownedSettings, foreignSettings]),
  registry: repeatedRead([sqliteNamespace, foreignNamespace])
} satisfies TopologyFixture

const acceptedTopologies = [
  {
    ...ownedTopology,
    description: "preserves SQLite from the registry when desired storage is unspecified",
    storage: "sqlite",
    wireBindings: [ownedBindingPayload]
  },
  {
    ...ownedTopology,
    description: "preserves legacy KV from the registry when desired storage is unspecified",
    registry: repeatedRead([kvNamespace]),
    storage: "legacy-kv",
    wireBindings: [ownedBindingPayload]
  },
  {
    ...externalTopology,
    description: "does not require or upload storage metadata for an external namespace",
    storage: "sqlite",
    wireBindings: [ownedBindingPayload, foreignSettings]
  }
] satisfies ReadonlyArray<
  TopologyFixture & {
    readonly description: string
    readonly storage: Workers.DurableObjectNamespaceWorkerBinding["storage"]
    readonly wireBindings: ReadonlyArray<unknown>
  }
>

const changedTopology =
  "A guarded Worker update cannot change Durable Object namespace topology. Use an authorized migration."
const unverifiedNamespaces = "The retained storage namespace identities could not be verified."

const refusedTopologies = [
  {
    ...ownedTopology,
    description: "refuses a swap between two named binding targets",
    desired: [
      { ...ownedBinding, className: "Second" },
      { ...secondBinding, className: "Island" }
    ],
    stored: twoNamespaces,
    settings: repeatedRead([ownedSettings, secondSettings]),
    registry: repeatedRead([sqliteNamespace, secondNamespace]),
    refusal: changedTopology
  },
  {
    ...ownedTopology,
    description: "refuses removing a second binding name for the same namespace",
    settings: repeatedRead([ownedSettings, { ...ownedSettings, name: "ALIAS" }]),
    refusal: changedTopology
  },
  {
    ...ownedTopology,
    description: "refuses when the last settings read reports a new alias",
    settings: { initial: [ownedSettings], later: [ownedSettings, { ...ownedSettings, name: "NEW_ALIAS" }] },
    refusal: changedTopology
  },
  {
    ...ownedTopology,
    description: "refuses an explicit namespace ID that differs from the verified ID",
    desired: [{ ...ownedBinding, namespaceId: replacementNamespaceId }],
    refusal: changedTopology
  },
  {
    ...externalTopology,
    description: "refuses changing an external binding environment",
    desired: [ownedBinding, { ...foreignBinding, environment: "changed" }],
    refusal: changedTopology
  },
  {
    ...ownedTopology,
    description: "refuses when an owned backend is omitted",
    registry: repeatedRead([ownedNamespace]),
    refusal: unverifiedNamespaces
  },
  {
    ...ownedTopology,
    description: "refuses when an owned backend is null",
    registry: repeatedRead([{ ...ownedNamespace, use_sqlite: null }]),
    refusal: unverifiedNamespaces
  },
  {
    ...ownedTopology,
    description: "refuses conflicting registry rows for one owned namespace ID",
    registry: repeatedRead([sqliteNamespace, kvNamespace]),
    refusal: unverifiedNamespaces
  },
  {
    ...ownedTopology,
    description: "refuses a declared backend that conflicts with the registry",
    desired: [{ ...ownedBinding, storage: "legacy-kv" }],
    refusal: changedTopology
  },
  {
    ...ownedTopology,
    description: "refuses when the last registry read no longer reports an owned backend",
    registry: { initial: [sqliteNamespace], later: [ownedNamespace] },
    refusal: unverifiedNamespaces
  },
  {
    ...ownedTopology,
    description: "refuses when the last registry read reports a different backend",
    registry: { initial: [sqliteNamespace], later: [kvNamespace] },
    refusal: unverifiedNamespaces
  }
] satisfies ReadonlyArray<TopologyFixture & { readonly description: string; readonly refusal: string }>

const reconcileTopology = Effect.fnUntraced(function* (fixture: TopologyFixture): Effect.fn.Return<
  {
    readonly result: Result.Result<Workers.Worker["Attributes"], Provider.ProviderError>
    readonly bodies: ReadonlyArray<unknown>
  },
  never,
  TestServices
> {
  const seen = yield* Ref.make<ReadonlyArray<string>>([])
  const uploaded = yield* Ref.make<ReadonlyArray<unknown>>([])
  const provider = yield* workerProvider
  const testClient = client({
    seen,
    replies: {
      [workerRead]: (preceding) =>
        success({
          bindings: A.contains(preceding, workerRead) ? fixture.settings.later : fixture.settings.initial
        }),
      [workerList]: () => success([{ id: workerName, tag: workerId }]),
      [namespaceList]: (preceding) =>
        success(A.contains(preceding, namespaceList) ? fixture.registry.later : fixture.registry.initial),
      [`PUT ${scriptPath}/${workerName}`]: () => success({ id: workerName, tag: workerId }),
      [`GET ${scriptPath}/${workerName}/subdomain`]: () => success({ enabled: false, previews_enabled: false }),
      [`GET ${scriptPath}/${workerName}/deployments`]: () => success({ deployments: [] })
    }
  }).pipe(
    HttpClient.tapRequest(
      Effect.fnUntraced(function* (request): Effect.fn.Return<void> {
        if (request.method !== "PUT") return
        assertInstanceOf(request.body, HttpBody.FormData)
        const metadata = request.body.formData.get("metadata")
        assertDefined(metadata)
        const body = yield* Effect.promise<unknown>(() => new Response(metadata).json())
        yield* Ref.update(uploaded, (requests) => A.append(requests, body))
      })
    )
  )
  const news = {
    name: workerName,
    script: "export class Island {}\nexport class Second {}\nexport default { fetch: () => new Response('fixture') };",
    workersDev: false
  }
  const result = yield* provider
    .reconcile({
      id: "ModelWorker",
      fqn: "ModelWorker",
      instanceId: "retained-worker",
      news,
      olds: news,
      output: { ...worker, durableObjectNamespaces: fixture.stored },
      bindings: A.map(fixture.desired, (binding) => ({ sid: binding.name, data: { bindings: [binding] } })),
      session: noopSession,
      protected: true,
      retainPhysical: true
    })
    .pipe(Effect.provideService(HttpClient.HttpClient, testClient), Effect.result)
  const bodies = yield* Ref.get(uploaded)
  return { result, bodies }
})

layer(providers, { excludeTestServices: true })("the pinned Cloudflare storage providers", (it) => {
  it.effect(
    "accepts the exact retained D1 UUID on inspection and update",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Provider.ProviderError, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      const provider = yield* databaseProvider
      const synthetic = client({ seen, replies: { [d1Read]: () => success(d1(databaseId)) } })
      assertDefined(provider.verifyPhysicalRetention)
      yield* provider.verifyPhysicalRetention(database).pipe(Effect.provideService(HttpClient.HttpClient, synthetic))
      const updated = yield* provider
        .reconcile(reconcileDatabase)
        .pipe(Effect.provideService(HttpClient.HttpClient, synthetic))
      expect(updated.databaseId).toBe(databaseId)
      const requests = yield* Ref.get(seen)
      expect(requests).toEqual([d1Read, d1Read])
    })
  )

  it.effect.each([
    { description: "missing", observed: () => missing(7404), reason: "The retained resource is missing." },
    {
      description: "replaced",
      observed: () => success(d1(replacementDatabaseId)),
      reason: "The retained resource's physical identity has changed."
    },
    {
      description: "unidentified",
      observed: () => success({ name: databaseName }),
      reason: "The retained resource's physical identity has changed."
    }
  ])(
    "refuses a $description retained D1 database before any name lookup or create",
    Effect.fnUntraced(function* ({
      observed,
      reason
    }: {
      readonly observed: () => Response
      readonly reason: string
    }): Effect.fn.Return<void, never, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      const provider = yield* databaseProvider
      const result = yield* provider.reconcile(reconcileDatabase).pipe(
        Effect.provideService(
          HttpClient.HttpClient,
          client({
            seen,
            replies: {
              [d1Read]: observed,
              [`GET ${dbPath}`]: () => success([d1(replacementDatabaseId)])
            }
          })
        ),
        Effect.result
      )
      assertFailure(
        Result.mapError(result, (error) => error.message),
        reason
      )
      const requests = yield* Ref.get(seen)
      expect(requests).toEqual([d1Read])
    })
  )

  it.effect(
    "keeps the unguarded D1 name recovery when the old UUID is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Provider.ProviderError, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      const provider = yield* databaseProvider
      const updated = yield* provider.reconcile({ ...reconcileDatabase, retainPhysical: false }).pipe(
        Effect.provideService(
          HttpClient.HttpClient,
          client({
            seen,
            replies: {
              [d1Read]: () => missing(7404),
              [`GET ${dbPath}`]: () => success([d1(replacementDatabaseId)])
            }
          })
        )
      )
      expect(updated.databaseId).toBe(replacementDatabaseId)
      const requests = yield* Ref.get(seen)
      expect(requests).toEqual([d1Read, `GET ${dbPath}`])
    })
  )

  it.effect.each([
    {
      description: "matching Worker and namespace identities",
      tag: workerId,
      binding: namespaceId,
      listed: namespaceId,
      valid: true
    },
    {
      description: "a replacement script with the same name",
      tag: replacementWorkerId,
      binding: namespaceId,
      listed: namespaceId,
      valid: false
    },
    {
      description: "a replacement namespace in script settings",
      tag: workerId,
      binding: replacementNamespaceId,
      listed: replacementNamespaceId,
      valid: false
    },
    {
      description: "a missing namespace behind a stale binding",
      tag: workerId,
      binding: namespaceId,
      listed: replacementNamespaceId,
      valid: false
    }
  ])(
    "verifies $description using fresh read-only observations",
    Effect.fnUntraced(function* ({
      tag,
      binding,
      listed,
      valid
    }: {
      readonly tag: string
      readonly binding: string
      readonly listed: string
      readonly valid: boolean
    }): Effect.fn.Return<void, never, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      const provider = yield* workerProvider
      assertDefined(provider.verifyPhysicalRetention)
      const result = yield* provider.verifyPhysicalRetention(worker).pipe(
        Effect.provideService(
          HttpClient.HttpClient,
          client({
            seen,
            replies: {
              [workerRead]: () => settings(binding),
              [workerList]: () => success([{ id: workerName, tag }]),
              [namespaceList]: () => scopes(listed)
            }
          })
        ),
        Effect.result
      )
      const requests = yield* Ref.get(seen)
      expect(requests).toEqual(tag === workerId ? [workerRead, workerList, namespaceList] : [workerRead, workerList])
      if (valid) assertSuccess(result, undefined)
      else
        assertFailure(
          Result.mapError(result, (error) => error.message),
          tag === workerId
            ? "The retained storage namespace identities could not be verified."
            : "The retained resource's physical identity has changed."
        )
    })
  )

  it.effect.each([
    {
      description: "writes one update when the retained identities match",
      displaced: false,
      additive: false,
      ambiguous: false
    },
    { description: "refuses a namespace addition before PUT", displaced: false, additive: true, ambiguous: false },
    {
      description: "refuses a replacement that appears during reconcile before the upload",
      displaced: true,
      additive: false,
      ambiguous: false
    },
    {
      description: "attempts an ambiguous retryable PUT exactly once",
      displaced: false,
      additive: false,
      ambiguous: true
    }
  ])(
    "$description",
    Effect.fnUntraced(function* ({
      displaced,
      additive,
      ambiguous
    }: {
      readonly displaced: boolean
      readonly additive: boolean
      readonly ambiguous: boolean
    }): Effect.fn.Return<void, never, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      const provider = yield* workerProvider
      const news = {
        name: workerName,
        script: `export class Island {}
          ${additive ? "export class Extra {}" : ""}
          export default { fetch: () => new Response('fixture') };`,
        workersDev: false
      }
      const workerPut = `PUT ${scriptPath}/${workerName}`
      const subdomain = `GET ${scriptPath}/${workerName}/subdomain`
      const deployments = `GET ${scriptPath}/${workerName}/deployments`
      const result = yield* provider
        .reconcile({
          id: "ModelWorker",
          fqn: "ModelWorker",
          instanceId: "retained-worker",
          news,
          olds: news,
          output: worker,
          bindings: [
            {
              sid: "island",
              data: { bindings: [{ type: "durable_object_namespace", name: "ISLAND", className: "Island" }] }
            },
            ...(additive
              ? [
                  {
                    sid: "extra",
                    data: {
                      bindings: [{ type: "durable_object_namespace" as const, name: "EXTRA", className: "Extra" }]
                    }
                  }
                ]
              : [])
          ],
          session: noopSession,
          protected: true,
          retainPhysical: true
        })
        .pipe(
          Effect.provideService(
            HttpClient.HttpClient,
            client({
              seen,
              replies: {
                [workerRead]: () => settings(namespaceId),
                [workerList]: (preceding) =>
                  success([
                    {
                      id: workerName,
                      tag: displaced && A.contains(preceding, workerList) ? replacementWorkerId : workerId
                    }
                  ]),
                [namespaceList]: () => scopes(namespaceId),
                [workerPut]: (preceding) =>
                  ambiguous && !A.contains(preceding, workerPut)
                    ? Response.json(
                        { success: false, errors: [{ code: 0, message: "Ambiguous upload" }], messages: [] },
                        { status: 503 }
                      )
                    : success({ id: workerName, tag: workerId }),
                [subdomain]: () => success({ enabled: false, previews_enabled: false }),
                [deployments]: () => success({ deployments: [] })
              }
            })
          ),
          Effect.result
        )
      const requests = yield* Ref.get(seen)
      if (displaced) {
        assertFailure(
          Result.mapError(result, (error) => error.message),
          "The retained resource's physical identity has changed."
        )
        expect(requests).toEqual([workerRead, workerList, namespaceList, workerRead, workerList])
      } else if (additive) {
        assertFailure(
          Result.mapError(result, (error) => error.message),
          "A guarded Worker update cannot change Durable Object namespace topology. Use an authorized migration."
        )
        expect(requests).toEqual([workerRead, workerList, namespaceList])
      } else if (ambiguous) {
        assertFailure(Result.mapError(result, DeployRetry.isTransient), true)
        expect(requests).toEqual([
          workerRead,
          workerList,
          namespaceList,
          workerRead,
          workerList,
          namespaceList,
          workerPut
        ])
      } else {
        assertSuccess(
          Result.map(result, ({ workerId, durableObjectNamespaces }) => ({ workerId, durableObjectNamespaces })),
          {
            workerId,
            durableObjectNamespaces: { Island: namespaceId }
          }
        )
        expect(requests).toEqual([
          workerRead,
          workerList,
          namespaceList,
          workerRead,
          workerList,
          namespaceList,
          workerPut,
          workerRead,
          subdomain,
          deployments
        ])
      }
    })
  )

  it.effect.each(acceptedTopologies)(
    "$description",
    Effect.fnUntraced(function* (
      fixture: (typeof acceptedTopologies)[number]
    ): Effect.fn.Return<void, never, TestServices> {
      const { result, bodies } = yield* reconcileTopology(fixture)
      assertSuccess(
        Result.map(result, (attrs) => attrs.durableObjectNamespaces),
        fixture.stored
      )
      expect(bodies).toEqual([
        expect.objectContaining({
          exports: { Island: { type: "durable-object", storage: fixture.storage } },
          bindings: expect.arrayContaining(A.map(fixture.wireBindings, (binding) => expect.objectContaining(binding)))
        })
      ])
    })
  )

  it.effect.each(refusedTopologies)(
    "$description",
    Effect.fnUntraced(function* (
      fixture: (typeof refusedTopologies)[number]
    ): Effect.fn.Return<void, never, TestServices> {
      const { result, bodies } = yield* reconcileTopology(fixture)
      assertFailure(
        Result.mapError(result, (error) => error.message),
        fixture.refusal
      )
      expect(bodies).toEqual([])
    })
  )

  it.effect.each([
    { description: "blocks a peer transfer by physical source name", guarded: true, sourceId: workerName },
    { description: "blocks a peer transfer by its logical source ID", guarded: true, sourceId: "ModelWorker" },
    { description: "completes the same transfer in an ordinary apply", guarded: false, sourceId: "ModelWorker" }
  ])(
    "$description",
    Effect.fnUntraced(function* ({
      guarded,
      sourceId
    }: {
      readonly guarded: boolean
      readonly sourceId: string
    }): Effect.fn.Return<void, never, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      const provider = yield* workerProvider
      const peerName = "inventory-staging-peer"
      const peerId = "20000000000000000000000000000003"
      const sourceProps = { name: workerName, workersDev: false }
      const peerProps = {
        name: peerName,
        workersDev: false,
        script: "export class Island {}\nexport default { fetch: () => new Response('fixture') };"
      }
      const resource = Alchemy.Resource<Workers.Worker>(Workers.Worker.Type)
      const source = yield* resource("ModelWorker", sourceProps).pipe(Alchemy.RemovalPolicy.protect())
      const peer = yield* resource("PeerWorker", peerProps)
      const sourceState = priorWorker({
        logicalId: "ModelWorker",
        props: sourceProps,
        attributes: worker,
        protect: true
      })
      const peerState = priorWorker({
        logicalId: "PeerWorker",
        props: peerProps,
        attributes: { ...worker, workerName: peerName, workerId: peerId, tags: [], durableObjectNamespaces: {} },
        protect: false
      })
      const empty = yield* Plan.destroy({ name: stack.name, stage: stack.stage })
      const native = {
        resources: {
          ModelWorker: {
            action: "noop",
            retainPhysical: guarded,
            resource: source,
            state: sourceState,
            provider,
            mode: undefined,
            downstream: [],
            bindings: []
          },
          PeerWorker: {
            action: "update",
            resource: peer,
            state: peerState,
            provider,
            mode: undefined,
            props: peerProps,
            downstream: [],
            bindings: [
              {
                action: "create",
                sid: "island",
                data: {
                  bindings: [
                    { type: "durable_object_namespace", name: "ISLAND", className: "Island", transferredFrom: sourceId }
                  ]
                }
              }
            ]
          }
        },
        actions: {},
        deletions: {},
        actionDeletions: {},
        cycleMembers: empty.cycleMembers,
        output: undefined
      } satisfies Plan.Plan
      const peerGet = `GET ${scriptPath}/${peerName}/settings`
      const peerPut = `PUT ${scriptPath}/${peerName}`
      const sourcePatch = `PATCH ${scriptPath}/${workerName}/settings`
      const result = yield* Apply.apply(native).pipe(
        Effect.provideService(
          HttpClient.HttpClient,
          client({
            seen,
            replies: {
              [peerGet]: (preceding) =>
                A.contains(preceding, peerPut) ? settings(namespaceId) : success({ bindings: [] }),
              [namespaceList]: () => scopes(namespaceId),
              [workerList]: () =>
                success([
                  {
                    id: workerName,
                    tag: workerId,
                    tags: ["alchemy:stack:inventory", "alchemy:stage:staging", "alchemy:id:ModelWorker"]
                  },
                  { id: peerName, tag: peerId }
                ]),
              [`GET ${scriptPath}/ModelWorker/settings`]: () => missing(10007),
              [workerRead]: () => settings(namespaceId),
              [peerPut]: () => success({ id: peerName, tag: peerId }),
              [sourcePatch]: () => success({}),
              [`GET ${scriptPath}/${peerName}/subdomain`]: () => success({ enabled: false, previews_enabled: false }),
              [`GET ${scriptPath}/${peerName}/deployments`]: () => success({ deployments: [] })
            }
          })
        ),
        Effect.result
      )
      const requests = yield* Ref.get(seen)
      const writes = A.filter(
        requests,
        (request) => Str.startsWith("PUT ")(request) || Str.startsWith("PATCH ")(request)
      )
      if (guarded) {
        assertFailure(
          Result.mapError(result, (error) => error.message),
          "A guarded apply cannot transfer a Durable Object from a retained Worker. Use an authorized migration."
        )
        expect(writes).toEqual([])
      } else {
        assertSuccess(result, undefined)
        expect(writes).toEqual([peerPut, sourcePatch, peerPut])
      }
    })
  )

  it.effect.each([
    {
      absent: false,
      description: "a same-name replacement",
      reason: "The retained resource's physical identity has changed."
    },
    { absent: true, description: "a missing script", reason: "The retained resource is missing." }
  ])(
    "refuses $description before preparing or uploading a bundle",
    Effect.fnUntraced(function* ({
      absent,
      reason
    }: {
      readonly absent: boolean
      readonly reason: string
    }): Effect.fn.Return<void, never, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      const provider = yield* workerProvider
      const news = { name: workerName, main: "this-fixture-must-not-be-opened.ts" }
      const result = yield* provider
        .reconcile({
          id: "ModelWorker",
          fqn: "ModelWorker",
          instanceId: "retained-worker",
          news,
          olds: news,
          output: worker,
          bindings: [],
          session: noopSession,
          protected: true,
          retainPhysical: true
        })
        .pipe(
          Effect.provideService(
            HttpClient.HttpClient,
            client({
              seen,
              replies: {
                [workerRead]: () => (absent ? missing(10007) : settings(namespaceId)),
                [workerList]: () => success([{ id: workerName, tag: replacementWorkerId }])
              }
            })
          ),
          Effect.result
        )
      assertFailure(
        Result.mapError(result, (error) => error.message),
        reason
      )
      const requests = yield* Ref.get(seen)
      expect(requests).toEqual(absent ? [workerRead] : [workerRead, workerList])
    })
  )
})
