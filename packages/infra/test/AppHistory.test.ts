/**
 * One history walk against disposable Git repositories or the explicitly selected preview account.
 *
 * @packageDocumentation
 */
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it } from "@effect/vitest"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { AppBranch, AppId, HistoryUnavailable } from "@beep/infra/AppHistory"
import { repositoryPreview } from "@beep/infra/AppPreview"
import { AppRepository } from "@beep/infra/AppRepository"
import { type ArtifactsAccess, definitionsLayer, repositoryLayer } from "@beep/infra/ArtifactsRepository"
import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
import { WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
import { WorkflowRunner } from "@beep/workflow/WorkflowRunner"

const catalog = WorkflowCatalog.layerMemory({ guards: [], actions: [], events: [] })
const definition = (version: number, initial = "Ready") =>
  WorkflowDefinition.make({
    id: "test-approval",
    version,
    initial,
    states: [WorkflowState.make({ name: "Ready", ending: true })]
  })
const main = AppBranch.make("main")
const draft = AppBranch.make("draft/review")
const first = definition(1)
const second = definition(2)
const contract = Effect.gen(function* () {
  const store = yield* WorkflowDefinitions
  expect((yield* Effect.flip(store.read(first.id, 1)))._tag).toBe("DefinitionNotFound")
  expect((yield* Effect.flip(store.save(definition(1, "Unknown"))))._tag).toBe("DefinitionRefused")
  yield* store.save(first)
  expect((yield* Effect.flip(store.save(first)))._tag).toBe("VersionTaken")
  yield* store.save(second)
  expect(yield* store.read(1)(first.id)).toEqual(first)
  expect(yield* store.read(second.id, 2)).toEqual(second)
})

it.effect("keeps workflow versions in memory", () =>
  contract.pipe(Effect.provide(WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalog))))
)

const localAccess = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.makeTempDirectoryScoped()
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  return {
    create: Effect.fn("Local.create")(
      function* (app: AppId) {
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
  const account = yield* Config.String("HISTORY_PREVIEW_ACCOUNT")
  const credential = yield* Config.Redacted("HISTORY_PREVIEW_TOKEN")
  const tokens = MutableHashMap.empty<AppId, Redacted.Redacted<string>>()
  const namespace = "inventory-history-test"
  return {
    create: Effect.fn("Preview.create")(function* (app: AppId) {
      const failed = () => HistoryUnavailable.make({ app })
      const response = yield* Effect.tryPromise({
        try: () =>
          fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/artifacts/namespaces/${namespace}/repos`, {
            method: "POST",
            headers: { Authorization: `Bearer ${Redacted.value(credential)}`, "Content-Type": "application/json" },
            body: JSON.stringify({ name: app })
          }),
        catch: failed
      })
      const body: unknown = yield* Effect.tryPromise({ try: () => response.json(), catch: failed })
      const created = yield* S.decodeUnknownEffect(
        S.Struct({ result: S.Struct({ token: S.RedactedFromValue(S.String) }) })
      )(body).pipe(Effect.mapError(failed))
      MutableHashMap.set(tokens, app, Redacted.make(`Authorization: Bearer ${Redacted.value(created.result.token)}`))
    }),
    remote: (app: AppId) =>
      Effect.succeed(new URL(`https://${account}.artifacts.cloudflare.net/git/${namespace}/${app}.git`)),
    authorization: (app: AppId) =>
      Effect.fromOption(MutableHashMap.get(tokens, app), () => HistoryUnavailable.make({ app }))
  } satisfies ArtifactsAccess
})

const checkPreview = Effect.fn("Test.preview")(function* (
  app: AppId,
  branch: AppBranch,
  hash: string,
  expected: WorkflowDefinition
) {
  const response = yield* repositoryPreview(app, branch)
  expect(response.headers.get("Content-Location")).toBe(`/apps/${app}/preview/${branch}`)
  expect(response.headers.get("ETag")).toBe(`"${hash}"`)
  const json = yield* Effect.promise(() => response.text())
  const actual = yield* S.decodeEffect(S.fromJsonString(WorkflowDefinition))(json)
  expect(actual).toEqual(expected)
})

const walk = Effect.gen(function* () {
  const run = yield* Config.option(Config.String("HISTORY_PREVIEW_RUN"))
  const name = O.getOrElse(run, () => "local")
  const app = AppId.make(`history-${name}-one`)
  const other = AppId.make(`history-${name}-two`)
  const access = yield* O.isSome(run) ? previewAccess : localAccess
  const layer = repositoryLayer(access).pipe(Layer.provide(catalog))
  yield* Effect.gen(function* () {
    const repo = yield* AppRepository
    yield* repo.create(app)
    yield* repo.create(other)
    yield* contract.pipe(Effect.provide(definitionsLayer(other)))
    const original = yield* repo.commit(app, main, first)
    expect(yield* repo.read(app, original)).toEqual(first)
    expect((yield* Effect.flip(repo.lookup(app, first.id, 2)))._tag).toBe("DefinitionNotFound")
    yield* repo.draft(app, draft)
    const next = yield* repo.commit(app, draft, second)
    yield* checkPreview(app, draft, next, second)
    expect(yield* repo.read(app, next)).toEqual(second)
    yield* checkPreview(app, main, original, first)
    expect(yield* repo.publish(app, draft)).toBe(next)
    yield* checkPreview(app, main, next, second)
    const restored = yield* Effect.gen(function* () {
      const runner = yield* WorkflowRunner
      const older = yield* runner.start(first.id, 1)
      const newer = yield* runner.start(second.id, 2)
      const records = Effect.all([runner.read(older), runner.read(newer)])
      const before = yield* records
      expect(before).toHaveLength(2)
      const revision = yield* repo.revert(app, original)
      expect(yield* records).toEqual(before)
      return revision
    }).pipe(
      Effect.provide(WorkflowRunner.layerMemory.pipe(Layer.provide(definitionsLayer(app)), Layer.provide(catalog)))
    )
    yield* checkPreview(app, main, restored, first)
    expect(yield* repo.lookup(app, first.id, 2)).toEqual(second)
    expect((yield* Effect.flip(repo.publish(app, draft)))._tag).toBe("HistoryUnavailable")
    const target = yield* Config.option(Config.String("HISTORY_TEST_MIRROR"))
    if (O.isSome(run) && O.isSome(target)) {
      const mirror = new URL(target.value)
      yield* repo.exportHistory(app, mirror)
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const refs = yield* spawner.string(ChildProcess.make("git", ["ls-remote", mirror.href]))
      expect(Str.includes("refs/heads/HEAD")(refs)).toBe(false)
      expect(Str.includes(`${restored}\trefs/heads/main`)(refs)).toBe(true)
      expect(Str.includes(`${next}\trefs/heads/${draft}`)(refs)).toBe(true)
      const after = yield* repo.commit(app, main, definition(3))
      expect(yield* repo.read(app, after)).toEqual(definition(3))
      expect(yield* spawner.string(ChildProcess.make("git", ["ls-remote", mirror.href]))).toBe(refs)
    }
  }).pipe(Effect.provide(layer))
})

it.live(
  "isolates apps, previews, publishes, reverts and retains pinned versions",
  () => walk.pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  180000
)
