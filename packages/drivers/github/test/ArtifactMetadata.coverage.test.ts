import { assert, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { ArtifactMetadata, StorageRecordInput } from "@beep/github/ArtifactMetadata"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"
import { UnknownValue } from "@beep/schema/Wire"

import { defectMessage } from "./support/fixtures.ts"
import { REPO, harness } from "./support/harness.ts"

const input = StorageRecordInput.make({
  name: "pkg:npm/widget",
  digest: "sha256:abc",
  registryUrl: "https://registry.example",
  repository: "widget"
})

it.effect(
  "unstubbed storage calls identify their member",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const message = yield* ArtifactMetadata.makeTest()
      .createStorageRecord(input)
      .pipe(Repo.provide(REPO), defectMessage)
    assert.match(message, /ArtifactMetadata.makeTest: createStorageRecord/)
  })
)

it.layer(Layer.mergeAll(ArtifactMetadata.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
  it.effect(
    "default layer retains fail-loud behavior",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ArtifactMetadata | Repo> {
      const service = yield* ArtifactMetadata
      const message = yield* service.createStorageRecord(input).pipe(Repo.provide(REPO), defectMessage)
      assert.match(message, /createStorageRecord/)
    })
  )
})

it.layer(
  Layer.mergeAll(ArtifactMetadata.layerTest({ createStorageRecord: () => Effect.succeed([17]) }), Repo.layer(REPO)),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "layer uses its supplied override",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, ArtifactMetadata | Repo> {
      const service = yield* ArtifactMetadata
      const created = yield* service.createStorageRecord(input)
      assert.deepStrictEqual(created, [17])
    })
  )
})

const { base, script } = harness([
  { status: 201, body: {} },
  { status: 201, body: { storage_records: [{ id: 17 }, {}, { id: "invalid" }, { id: 0 }] } }
])

it.layer(ArtifactMetadata.layer.pipe(Layer.provideMerge(base)), { timeout: "30 seconds" })((it) => {
  it.effect(
    "missing records produce an empty list; only numeric IDs survive",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ArtifactMetadata | Repo> {
      const service = yield* ArtifactMetadata
      const first = yield* service.createStorageRecord(input)
      assert.deepStrictEqual(first, [])
      const second = yield* service.createStorageRecord(
        StorageRecordInput.make(Struct.assign(input, { artifactUrl: "https://artifact.example", path: "dist/file" }))
      )
      assert.deepStrictEqual(second, [17, 0])
      assert.deepStrictEqual(
        A.map(script.calls, (call) => call.path),
        ["/orgs/acme/artifacts/metadata/storage-record", "/orgs/acme/artifacts/metadata/storage-record"]
      )
      const body = yield* Effect.fromOption(
        A.get(script.calls, 1).pipe(O.flatMap((call) => O.fromUndefinedOr(call.body)))
      )
      const sent = yield* UnknownValue.FromJson.decodeEffect(body)
      assert.deepStrictEqual(sent, {
        name: input.name,
        digest: input.digest,
        registry_url: input.registryUrl,
        repository: input.repository,
        artifact_url: "https://artifact.example",
        path: "dist/file"
      })
    })
  )
})
