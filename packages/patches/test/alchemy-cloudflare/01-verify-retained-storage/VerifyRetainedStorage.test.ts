/**
 * Without the patch, Cloudflare providers cannot verify retained storage and recover missing resources by name.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as D1 from "@alchemy.run/cloudflare/D1"
import * as Workers from "@alchemy.run/cloudflare/Workers"
import * as Credentials from "@distilled.cloud/cloudflare/Credentials"
import * as Provider from "alchemy/Provider"
import { noopSession } from "alchemy/Report"
import { Stack } from "alchemy/Stack"
import { Stage } from "alchemy/Stage"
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
const addedNamespaceId = "30000000000000000000000000000003"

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
  Platform.PlatformServices
)
const providers = Layer.mergeAll(D1.ProviderLive(), Workers.LiveWorkerProvider()).pipe(Layer.provideMerge(services))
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

type TestServices = Layer.Success<typeof providers>

layer(providers)("the pinned Cloudflare storage providers", (it) => {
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
    { description: "missing", observed: () => missing(7404) },
    { description: "replaced", observed: () => success(d1(replacementDatabaseId)) },
    { description: "unidentified", observed: () => success({ name: databaseName }) }
  ])(
    "refuses a $description retained D1 database before any name lookup or create",
    Effect.fnUntraced(function* ({
      observed
    }: {
      readonly observed: () => Response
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
        "The retained D1 database UUID, account, or name could not be verified."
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
            ? "The retained Worker's Durable Object namespace identities could not be verified."
            : "The retained Worker's immutable script ID has changed."
        )
    })
  )

  it.effect.each([
    { description: "writes one update when the retained identities match", displaced: false, additive: false },
    { description: "adds a class while retaining the original namespace identity", displaced: false, additive: true },
    {
      description: "refuses a replacement that appears during reconcile before the upload",
      displaced: true,
      additive: false
    }
  ])(
    "$description",
    Effect.fnUntraced(function* ({
      displaced,
      additive
    }: {
      readonly displaced: boolean
      readonly additive: boolean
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
                [workerRead]: (preceding) =>
                  additive && A.contains(preceding, workerPut)
                    ? success({
                        bindings: [
                          {
                            type: "durable_object_namespace",
                            name: "ISLAND",
                            class_name: "Island",
                            namespace_id: namespaceId
                          },
                          {
                            type: "durable_object_namespace",
                            name: "EXTRA",
                            class_name: "Extra",
                            namespace_id: addedNamespaceId
                          }
                        ]
                      })
                    : settings(namespaceId),
                [workerList]: (preceding) =>
                  success([
                    {
                      id: workerName,
                      tag: displaced && A.contains(preceding, workerList) ? replacementWorkerId : workerId
                    }
                  ]),
                [namespaceList]: () => scopes(namespaceId),
                [workerPut]: () => success({ id: workerName, tag: workerId }),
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
          "The retained Worker's immutable script ID has changed."
        )
        expect(requests).toEqual([workerRead, workerList, namespaceList, namespaceList, workerRead, workerList])
      } else {
        assertSuccess(
          Result.map(result, ({ workerId, durableObjectNamespaces }) => ({ workerId, durableObjectNamespaces })),
          {
            workerId,
            durableObjectNamespaces: { Island: namespaceId, ...(additive ? { Extra: addedNamespaceId } : {}) }
          }
        )
        expect(requests).toEqual([
          workerRead,
          workerList,
          namespaceList,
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

  it.effect.each([
    {
      absent: false,
      description: "a same-name replacement",
      reason: "The retained Worker's immutable script ID has changed."
    },
    { absent: true, description: "a missing script", reason: "The retained Worker is missing." }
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
