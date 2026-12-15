/**
 * One history walk against disposable Git repositories or the explicitly selected preview account.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { AppBranch, AppId, HistoryUnavailable } from "@beep/infra/AppHistory"
import { repositoryPreview } from "@beep/infra/AppPreview"
import { AppRepository } from "@beep/infra/AppRepository"
import type { ArtifactsAccess } from "@beep/infra/ArtifactsRepository"
import { definitionsLayer, repositoryLayer } from "@beep/infra/ArtifactsRepository"
import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
import { WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
import { DefinitionNotFound, DefinitionRefused, VersionTaken } from "@beep/workflow/WorkflowErrors"
import { WorkflowRunner } from "@beep/workflow/WorkflowRunner"

const catalog = WorkflowCatalog.layerMemory({ guards: [], actions: [], events: [] })
const definition = (version: number) =>
  WorkflowDefinition.make({
    id: "test-approval",
    version,
    initial: "Ready",
    states: [WorkflowState.make({ name: "Ready", ending: true })]
  })
const main = AppBranch.make("main")
const draft = AppBranch.make("draft/review")
const first = definition(1)
const second = definition(2)
const contract = Effect.gen(function* () {
  const store = yield* WorkflowDefinitions
  const missing = yield* Effect.flip(store.read(first.id, 1))
  expect(DefinitionNotFound.is(missing)).toBe(true)
  const invalid = WorkflowDefinition.make(Struct.assign(first, { initial: "Unknown" }))
  const rejected = yield* Effect.flip(store.save(invalid))
  expect(DefinitionRefused.is(rejected)).toBe(true)
  yield* store.save(first)
  const duplicate = yield* Effect.flip(store.save(first))
  expect(VersionTaken.is(duplicate)).toBe(true)
  yield* store.save(second)
  const pinned = yield* store.read(1)(first.id)
  const latest = yield* store.read(second.id, 2)
  expect(pinned).toEqual(first)
  expect(latest).toEqual(second)
})

layer(WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalog)))((it) => {
  it.effect("keeps workflow versions in memory", () => contract)
})

const localAccess = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.makeTempDirectoryScoped()
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  return {
    create: Effect.fn("Local.create")(
      function* (app: AppId): Effect.fn.Return<void, HistoryUnavailable | PlatformError.PlatformError> {
        const code = yield* spawner.exitCode(
          ChildProcess.make("git", ["init", "--bare", "-b", "main", `${root}/${app}`])
        )
        if (code !== 0) return yield* HistoryUnavailable.make({ app })
      },
      (effect, app) => Effect.mapError(effect, () => HistoryUnavailable.make({ app }))
    ),
    remote: (app: AppId) => Effect.succeed(new URL(`file://${root}/${app}`)),
    authorization: () => Effect.succeed(Redacted.make(""))
  } satisfies ArtifactsAccess
})

const previewAccess = Effect.gen(function* () {
  const client = yield* HttpClient.HttpClient
  const account = yield* Config.String("HISTORY_PREVIEW_ACCOUNT")
  const credential = yield* Config.Redacted("HISTORY_PREVIEW_TOKEN")
  const tokens = MutableHashMap.empty<AppId, Redacted.Redacted<string>>()
  const namespace = "inventory-history-test"
  return {
    create: Effect.fn("Preview.create")(function* (app: AppId): Effect.fn.Return<void, HistoryUnavailable> {
      const failed = () => HistoryUnavailable.make({ app })
      const created = yield* HttpClientRequest.post(
        `https://api.cloudflare.com/client/v4/accounts/${account}/artifacts/namespaces/${namespace}/repos`
      ).pipe(
        HttpClientRequest.bearerToken(credential),
        HttpClientRequest.bodyJson({ name: app }),
        Effect.flatMap(client.execute),
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap(
          HttpClientResponse.schemaBodyJson(
            S.Struct({ result: S.Struct({ token: S.RedactedFromValue(S.NonEmptyString) }) })
          )
        ),
        Effect.mapError(failed)
      )
      MutableHashMap.set(tokens, app, Redacted.make(`Authorization: Bearer ${Redacted.value(created.result.token)}`))
    }),
    remote: (app: AppId) =>
      Effect.succeed(new URL(`https://${account}.artifacts.cloudflare.net/git/${namespace}/${app}.git`)),
    authorization: (app: AppId) =>
      Effect.fromOption(MutableHashMap.get(tokens, app), () => HistoryUnavailable.make({ app }))
  } satisfies ArtifactsAccess
})

const checkPreview = Effect.fn("Test.preview")(function* ({
  app,
  branch,
  hash,
  expected
}: {
  readonly app: AppId
  readonly branch: AppBranch
  readonly hash: string
  readonly expected: WorkflowDefinition
}): Effect.fn.Return<void, HistoryUnavailable | S.SchemaError, AppRepository> {
  const response = yield* repositoryPreview({ app, branch })
  expect(response.headers.get("Content-Location")).toBe(`/apps/${app}/preview/${branch}`)
  expect(response.headers.get("ETag")).toBe(`"${hash}"`)
  const json = yield* Effect.promise(() => response.text())
  const actual = yield* WorkflowDefinition.FromJson.decodeEffect(json)
  expect(actual).toEqual(expected)
})

const fixture = Effect.gen(function* () {
  const run = yield* Config.option(Config.String("HISTORY_PREVIEW_RUN"))
  const name = O.match(run, { onNone: () => "local", onSome: (value) => `preview-${value}` })
  const app = AppId.make(`history-${name}-one`)
  const other = AppId.make(`history-${name}-two`)
  return { app, other, run }
})

const history = Layer.unwrap(
  Effect.gen(function* () {
    const { app, other, run } = yield* fixture
    const access = yield* O.match(run, { onNone: () => localAccess, onSome: () => previewAccess })
    const runner = WorkflowRunner.layerMemory.pipe(Layer.provide(definitionsLayer(app)))
    return Layer.merge(runner, definitionsLayer(other)).pipe(
      Layer.provideMerge(repositoryLayer(access)),
      Layer.provide(catalog)
    )
  })
).pipe(Layer.provideMerge(NodeServices.layer), Layer.provide(FetchHttpClient.layer))

const walk = Effect.gen(function* () {
  const { app, other, run } = yield* fixture
  const repo = yield* AppRepository
  yield* repo.create(app)
  yield* repo.create(other)
  yield* contract
  const firstModule = 'export default { fetch() { return new Response("first") } }'
  const secondModule = 'export default { fetch() { return new Response("second") } }'
  const original = yield* repo.commit({ app, branch: main, definition: first, source: firstModule })
  const saved = yield* repo.read({ app, version: original })
  expect(saved).toEqual(first)
  const missing = yield* Effect.flip(repo.lookup({ app, id: first.id, version: 2 }))
  expect(DefinitionNotFound.is(missing)).toBe(true)
  yield* repo.draft({ app, branch: draft })
  const next = yield* repo.commit({ app, branch: draft, definition: second, source: secondModule })
  const unpublished = yield* Effect.flip(repo.source({ app, version: next }))
  expect(HistoryUnavailable.is(unpublished)).toBe(true)
  yield* checkPreview({ app, branch: draft, hash: next, expected: second })
  const draftDefinition = yield* repo.read({ app, version: next })
  expect(draftDefinition).toEqual(second)
  yield* checkPreview({ app, branch: main, hash: original, expected: first })
  const published = yield* repo.publish({ app, branch: draft })
  expect(published).toBe(next)
  const newCode = yield* repo.source({ app, version: next })
  expect(newCode).toBe(secondModule)
  const oldCode = yield* repo.source({ app, version: original })
  expect(oldCode).toBe(firstModule)
  yield* O.match(run, {
    onNone: () => Effect.void,
    onSome: () => Effect.log(`Sandbox fixture ${app} ${original} ${next}`)
  })
  yield* checkPreview({ app, branch: main, hash: next, expected: second })

  const runner = yield* WorkflowRunner
  const older = yield* runner.start(first.id, 1)
  const newer = yield* runner.start(second.id, 2)
  const records = Effect.all([runner.read(older), runner.read(newer)], { concurrency: 1 })
  const before = yield* records
  expect(before).toHaveLength(2)
  const restored = yield* repo.revert({ app, version: original })
  const restoredCode = yield* repo.source({ app, version: restored })
  expect(restoredCode).toBe(firstModule)
  const afterRevert = yield* records
  expect(afterRevert).toEqual(before)
  yield* checkPreview({ app, branch: main, hash: restored, expected: first })
  const pinned = yield* repo.lookup({ app, id: first.id, version: 2 })
  expect(pinned).toEqual(second)
  const stale = yield* Effect.flip(repo.publish({ app, branch: draft }))
  expect(HistoryUnavailable.is(stale)).toBe(true)
  const target = yield* Config.option(Config.URL("HISTORY_TEST_MIRROR"))
  const checkMirror = Effect.fn("Test.checkMirror")(function* (
    mirror: URL
  ): Effect.fn.Return<
    void,
    HistoryUnavailable | DefinitionRefused | VersionTaken | PlatformError.PlatformError,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    yield* repo.exportHistory({ app, mirror })
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const refs = yield* spawner.string(ChildProcess.make("git", ["ls-remote", mirror.href]))
    expect(Str.includes("refs/heads/HEAD")(refs)).toBe(false)
    expect(Str.includes(`${restored}\trefs/heads/main`)(refs)).toBe(true)
    expect(Str.includes(`${next}\trefs/heads/${draft}`)(refs)).toBe(true)
    const after = yield* repo.commit({ app, branch: main, definition: definition(3) })
    const latest = yield* repo.read({ app, version: after })
    expect(latest).toEqual(definition(3))
    const unchanged = yield* spawner.string(ChildProcess.make("git", ["ls-remote", mirror.href]))
    expect(unchanged).toBe(refs)
  })
  yield* run.pipe(
    O.flatMap(() => target),
    O.match({ onNone: () => Effect.void, onSome: checkMirror })
  )
  const workflowOnly = yield* repo.commit({ app, branch: main, definition: definition(4) })
  const retained = yield* repo.source({ app, version: workflowOnly })
  expect(retained).toBe(firstModule)
})

layer(history, { excludeTestServices: true })((it) => {
  it.effect("isolates apps, previews, publishes, reverts and retains pinned versions", () => walk, 180000)
})
