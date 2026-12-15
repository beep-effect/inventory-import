import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"

import { GitHubContent } from "@beep/github/GitHubContent"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo, RepoRef } from "@beep/github/Repo"

import type { ScriptedFetch } from "./support/fixtures.ts"
import { defectMessage } from "./support/fixtures.ts"
import { assertFailsWith, resourceCase } from "./support/services.ts"

const STUB_REPO = RepoRef.make({ owner: "o", repo: "r" })

describe("GitHubContent coverage", () => {
  for (const [name, body] of [
    ["null content", { type: "file", encoding: "base64", content: null }],
    ["omitted content", { type: "file", encoding: "base64" }],
    ["wrong-type content", { type: "file", encoding: "base64", content: 42 }],
    ["malformed base64 content", { type: "file", encoding: "base64", content: "a G V\n" }],
    ["null response", null]
  ] as const) {
    resourceCase({
      name: `fails typed on ${name} through both file APIs`,
      layer: GitHubContent.layer,
      replies: [
        { status: 200, body },
        { status: 200, body }
      ],
      use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, unknown, GitHubContent | Repo> {
        const content = yield* GitHubContent
        yield* assertFailsWith({
          effect: content.getFile("invalid", {}),
          kind: "Decode",
          operation: "GitHubContent.getFile"
        })
        yield* assertFailsWith({
          effect: content.getFileOption("invalid", {}),
          kind: "Decode",
          operation: "GitHubContent.getFile"
        })
        assert.strictEqual(script.count(), 2)
      })
    })
  }

  for (const { name, body, rendered } of [
    { name: "omitted", body: { type: "file", content: "" }, rendered: "undefined" },
    { name: "null", body: { type: "file", encoding: null, content: "" }, rendered: "null" },
    { name: "string", body: { type: "file", encoding: 'utf"8\n', content: "" }, rendered: '"utf\\"8\\n"' }
  ]) {
    resourceCase({
      name: `rejects ${name} encoding through both file APIs without a defect`,
      layer: GitHubContent.layer,
      replies: [
        { status: 200, body },
        { status: 200, body }
      ],
      use: Effect.fnUntraced(function* (): Effect.fn.Return<void, string | O.Option<string>, GitHubContent | Repo> {
        const content = yield* GitHubContent
        const reads: ReadonlyArray<Effect.Effect<string | O.Option<string>, GitHubError, Repo>> = [
          content.getFile("invalid", {}),
          content.getFileOption("invalid", {})
        ]
        for (const read of reads) {
          const error = yield* assertFailsWith({ effect: read, kind: "Rejected", operation: "GitHubContent.getFile" })
          assert.strictEqual(error.status, 422)
          assert.strictEqual(
            error.reason,
            `invalid came back with encoding ${rendered} — it is probably too large for the contents API`
          )
        }
      })
    })
  }

  it.effect(
    "unstubbed members name the missing override when they run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const content = GitHubContent.makeTest()
      const getFile = yield* content.getFile("a", {}).pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(getFile, /getFile\(\) was called but not stubbed/)
      const getFileOption = yield* content.getFileOption("a", {}).pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(getFileOption, /getFileOption\(\) was called but not stubbed/)
    })
  )

  it.layer(
    Layer.merge(
      GitHubContent.layerTest({
        getFile: dual(2, (_path: string, _options: unknown) => Effect.succeed("text")),
        getFileOption: dual(2, (_path: string, _options: unknown) => Effect.succeedSome("text"))
      }),
      Repo.layer(STUB_REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "test layer preserves both overrides",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubContent | Repo> {
        const content = yield* GitHubContent
        const gotFile = yield* content.getFile("a", {})
        assert.strictEqual(gotFile, "text")
        const gotFileOption = yield* content.getFileOption("a", {})
        assertSome(gotFileOption, "text")
      })
    )
  })

  it.layer(GitHubContent.layerTest(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "default test layer leaves reads unstubbed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubContent> {
        const content = yield* GitHubContent
        const getFile = yield* content.getFile("a", {}).pipe(Repo.provide(STUB_REPO), defectMessage)
        assert.match(getFile, /getFile/)
      })
    )
  })

  resourceCase({
    name: "rejects non-files, preserves option success, and catches only absence",
    layer: GitHubContent.layer,
    replies: [
      { status: 200, body: { type: "symlink" } },
      { status: 200, body: { type: "submodule" } },
      { status: 200, body: { type: "file", encoding: "base64", content: " a G V s\nb G 8=\t" } },
      { status: 404, body: { message: "Not Found" } },
      { status: 200, body: { type: "file", encoding: "none", content: "" } }
    ],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, unknown, GitHubContent | Repo> {
      const content = yield* GitHubContent
      for (const type of ["symlink", "submodule"]) {
        const error = yield* assertFailsWith({
          effect: content.getFile("link", {}),
          kind: "Rejected",
          operation: "GitHubContent.getFile"
        })
        assert.include(error.reason, `is a ${type}, not a file`)
      }
      const onTopic = yield* content.getFileOption("a", { ref: "topic" })
      assertSome(onTopic, "hello")
      assert.strictEqual(script.queryOf(2).get("ref"), "topic")
      const missing = yield* content.getFileOption("missing", {})
      assertNone(missing)
      const error = yield* assertFailsWith({
        effect: content.getFileOption("large", {}),
        kind: "Rejected",
        operation: "GitHubContent.getFile"
      })
      assert.include(error.reason, 'encoding "none"')
    })
  })
})
