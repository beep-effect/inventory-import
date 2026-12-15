import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertFalse, assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"

import type { GitHubError } from "@beep/github/GitHubError"
import type { GitHubReleasePageOptions } from "@beep/github/GitHubRelease"
import { GitHubRelease, ReleaseAsset, ReleaseInfo } from "@beep/github/GitHubRelease"
import { Repo } from "@beep/github/Repo"
import { PageOptions } from "@beep/github/Rest"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { REPO } from "./support/harness.ts"
import { callAt, resourceCase, sentBody, unstubbedMessage } from "./support/services.ts"

const release = ReleaseInfo.make({
  id: 1,
  tag: "v1",
  name: "One",
  body: "Notes",
  draft: false,
  prerelease: true,
  url: "web",
  uploadUrl: "upload"
})
const asset = ReleaseAsset.make({ id: 2, name: "a.zip", url: "download", size: 3 })
const raw = {
  id: 1,
  tag_name: "v1",
  name: "One",
  body: "Notes",
  draft: false,
  prerelease: true,
  html_url: "web",
  upload_url: "upload"
}
const rawAsset = { id: 2, name: "a.zip", browser_download_url: "download", size: 3 }
const upload = { name: "a", data: "x", contentType: "text/plain" }

const failureOf = (result: Result.Result<unknown, GitHubError>) =>
  Result.mapError(result, (error) => ({ kind: error.kind, operation: error.operation }))

describe("GitHubRelease coverage", () => {
  it.layer(Layer.mergeAll(GitHubRelease.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "every unstubbed member names itself; overrides and layer defaults are honored",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubRelease | Repo> {
        const service = GitHubRelease.makeTest()
        const calls: ReadonlyArray<readonly [string, Effect.Effect<unknown, GitHubError, Repo>]> = [
          ["create", service.create({ tag: "v1" })],
          ["getByTag", service.getByTag("v1")],
          ["getByTagOption", service.getByTagOption("v1")],
          ["list", service.list()],
          ["update", service.update(1, {})],
          ["uploadAsset", service.uploadAsset(release, upload)],
          ["listAssets", service.listAssets(1, {})]
        ]
        for (const [name, call] of calls) {
          const message = yield* unstubbedMessage(call)
          assert.include(message, `GitHubRelease.makeTest: ${name}() was called but not stubbed`)
        }
        const stub = GitHubRelease.makeTest({
          create: () => Effect.succeed(release),
          getByTag: () => Effect.succeed(release),
          getByTagOption: () => Effect.succeedSome(release),
          list: () => Effect.succeed([release]),
          update: dual(2, (_id: number, _patch: object) => Effect.succeed(release)),
          uploadAsset: dual(2, (_release: ReleaseInfo, _asset: object) => Effect.succeed(asset)),
          listAssets: dual(2, (_id: number, _options: GitHubReleasePageOptions) => Effect.succeed([asset]))
        })
        const created = yield* stub.create({ tag: "v1" })
        assert.deepStrictEqual(created, release)
        const gotByTag = yield* stub.getByTag("v1")
        assert.deepStrictEqual(gotByTag, release)
        const gotByTagOption = yield* stub.getByTagOption("v1")
        assertSome(gotByTagOption, release)
        const listed = yield* stub.list()
        assert.deepStrictEqual(listed, [release])
        const updated = yield* stub.update(1, {})
        assert.deepStrictEqual(updated, release)
        const uploaded = yield* stub.uploadAsset(release, upload)
        assert.deepStrictEqual(uploaded, asset)
        const assets = yield* stub.listAssets(1, {})
        assert.deepStrictEqual(assets, [asset])
        const defaults = yield* GitHubRelease
        const fromLayer = yield* unstubbedMessage(defaults.list())
        assert.include(fromLayer, "GitHubRelease.makeTest: list()")
      })
    )
  })

  resourceCase({
    name: "projects releases and assets, forwards optional fields and pagination, and only swallows absence",
    layer: GitHubRelease.layer,
    replies: [
      { status: 201, body: raw },
      { status: 201, body: { ...raw, name: null, body: null } },
      { status: 200, body: raw },
      { status: 404, body: { message: "Not Found" } },
      { status: 401, body: { message: "Bad credentials" } },
      { status: 200, body: [raw] },
      { status: 200, body: [raw] },
      { status: 200, body: raw },
      { status: 200, body: { ...raw, name: null, body: null } },
      { status: 201, body: rawAsset },
      { status: 201, body: rawAsset },
      { status: 200, body: [rawAsset] },
      { status: 200, body: [rawAsset] }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, unknown, GitHubRelease | Repo> {
      const service = yield* GitHubRelease
      const created = yield* service.create({
        tag: "v1",
        name: "One",
        body: "Notes",
        draft: false,
        prerelease: true,
        generateReleaseNotes: false
      })
      assert.deepStrictEqual(created, release)
      const createdBody = yield* sentBody(callAt(script, 0))
      assert.deepStrictEqual(createdBody, {
        tag_name: "v1",
        name: "One",
        body: "Notes",
        draft: false,
        prerelease: true,
        generate_release_notes: false
      })
      const minimal = yield* service.create({ tag: "v1" })
      assert.strictEqual(minimal.name, "")
      assert.strictEqual(minimal.body, "")
      const minimalBody = yield* sentBody(callAt(script, 1))
      assert.deepStrictEqual(minimalBody, { tag_name: "v1" })
      const found = yield* service.getByTagOption("v1")
      assertSome(found, release)
      const absent = yield* service.getByTagOption("absent")
      assertNone(absent)
      const denied = yield* Effect.result(service.getByTagOption("private"))
      assertFailure(
        Result.mapError(denied, (error) => error.kind),
        "Unauthorized"
      )
      const listed = yield* service.list()
      assert.deepStrictEqual(listed, [release])
      const paged = yield* service.list({ page: PageOptions.make({ perPage: 7, maxPages: 1 }) })
      assert.deepStrictEqual(paged, [release])
      assert.strictEqual(script.queryOf(6).get("per_page"), "7")
      const updated = yield* service.update(1, { name: "One", body: "Notes", draft: false, prerelease: true })
      assert.deepStrictEqual(updated, release)
      const updatedBody = yield* sentBody(callAt(script, 7))
      assert.deepStrictEqual(updatedBody, { name: "One", body: "Notes", draft: false, prerelease: true })
      const cleared = yield* service.update(1, {})
      assert.strictEqual(cleared.body, "")
      assert.include(["", "{}", undefined], callAt(script, 8).body)
      const textAsset = yield* service.uploadAsset(release, { name: "a.zip", data: "abc", contentType: "text/plain" })
      assert.deepStrictEqual(textAsset, asset)
      const labelled = yield* service.uploadAsset(release, {
        name: "a.zip",
        data: new Uint8Array([1, 2, 3]),
        contentType: "application/zip",
        label: "Archive"
      })
      assert.deepStrictEqual(labelled, asset)
      assert.strictEqual(script.queryOf(9).get("name"), "a.zip")
      assertFalse(script.queryOf(9).has("label"))
      assert.strictEqual(script.queryOf(10).get("label"), "Archive")
      assert.strictEqual(new URL(callAt(script, 9).url).host, "uploads.github.com")
      const assets = yield* service.listAssets(1, {})
      assert.deepStrictEqual(assets, [asset])
      const pagedAssets = yield* service.listAssets(1, { page: PageOptions.make({ perPage: 9, maxPages: 1 }) })
      assert.deepStrictEqual(pagedAssets, [asset])
      assert.strictEqual(script.queryOf(12).get("per_page"), "9")
    })
  })
})

describe("GitHubRelease decode failures", () => {
  for (const [field, value] of [
    ["id", 1.5],
    ["draft", "false"],
    ["prerelease", 1],
    ["name", false],
    ["body", 42]
  ] as const) {
    const invalid = { ...raw, [field]: value }
    resourceCase({
      name: `returns operation-specific release decode failures for invalid ${field}=${value}`,
      layer: GitHubRelease.layer,
      replies: [
        { status: 200, body: invalid },
        { status: 201, body: invalid },
        { status: 200, body: [raw, invalid] },
        { status: 200, body: invalid },
        { status: 200, body: invalid }
      ],
      use: Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GitHubRelease | Repo> {
        const service = yield* GitHubRelease
        const byTag = yield* Effect.result(service.getByTag("v1"))
        assertFailure(failureOf(byTag), { kind: "Decode", operation: "GitHubRelease.getByTag" })
        const created = yield* Effect.result(service.create({ tag: "v1" }))
        assertFailure(failureOf(created), { kind: "Decode", operation: "GitHubRelease.create" })
        const listed = yield* Effect.result(service.list())
        assertFailure(failureOf(listed), { kind: "Decode", operation: "GitHubRelease.list" })
        const updated = yield* Effect.result(service.update(1, {}))
        assertFailure(failureOf(updated), { kind: "Decode", operation: "GitHubRelease.update" })
        const optional = yield* Effect.result(service.getByTagOption("v1"))
        assertFailure(failureOf(optional), { kind: "Decode", operation: "GitHubRelease.getByTag" })
      })
    })
  }

  for (const size of [1.5, "3", null]) {
    resourceCase({
      name: `returns a typed asset decode failure for invalid size=${size}`,
      layer: GitHubRelease.layer,
      replies: [{ status: 200, body: [rawAsset, { ...rawAsset, size }] }],
      use: Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GitHubRelease | Repo> {
        const service = yield* GitHubRelease
        const assets = yield* Effect.result(service.listAssets(1, {}))
        assertFailure(failureOf(assets), { kind: "Decode", operation: "GitHubRelease.listAssets" })
      })
    })
  }
})

describe("ReleaseInfo schema-derived properties", () => {
  roundTrips({ name: "ReleaseInfo through its codec", schema: ReleaseInfo })
})
