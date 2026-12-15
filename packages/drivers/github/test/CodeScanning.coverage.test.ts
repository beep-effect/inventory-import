import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"

import { CodeScanning } from "@beep/github/CodeScanning"
import { RecordedCall } from "@beep/github/GitHubClient"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"

import { defectMessage } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { fixtureCase } from "./support/services.ts"

describe("CodeScanning test doubles", () => {
  it.effect(
    "default methods identify the missing override when they run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const service = CodeScanning.makeTest()
      const inRepo = Repo.provide(REPO)
      const configure = yield* service.configure({}).pipe(inRepo, defectMessage)
      assert.match(configure, /CodeScanning\.makeTest: configure\(\) was called but not stubbed/)
      const languages = yield* service.languages.pipe(inRepo, defectMessage)
      assert.strictEqual(languages, "CodeScanning.makeTest: languages() was called but not stubbed — pass an override.")
    })
  )

  it.layer(Layer.mergeAll(CodeScanning.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "default layer exposes the same fail-loud double",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, CodeScanning | Repo> {
        const service = yield* CodeScanning
        const repo = yield* Repo
        const message = yield* service.configure({}).pipe(Repo.provide(repo), defectMessage)
        assert.match(message, /CodeScanning\.makeTest: configure/)
      })
    )
  })

  it.layer(
    Layer.mergeAll(
      CodeScanning.layerTest({ configure: () => Effect.void, languages: Effect.succeed(["Go"]) }),
      Repo.layer(REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "layer preserves all supplied overrides",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, CodeScanning | Repo> {
        const service = yield* CodeScanning
        const configured = yield* service.configure({})
        assert.strictEqual(configured, undefined)
        const languages = yield* service.languages
        assert.deepStrictEqual(languages, ["Go"])
      })
    )
  })
})

fixtureCase({
  name: "an empty setup leaves every setting alone",
  layer: CodeScanning.layer,
  fixtures: { request: { "PATCH /repos/{owner}/{repo}/code-scanning/default-setup": Result.succeed({}) } },
  use: Effect.fnUntraced(function* (
    requested: ReadonlyArray<RecordedCall>
  ): Effect.fn.Return<void, GitHubError, CodeScanning | Repo> {
    const service = yield* CodeScanning
    yield* service.configure({})
    assert.deepStrictEqual(requested, [
      RecordedCall.make({
        kind: "request",
        route: "PATCH /repos/{owner}/{repo}/code-scanning/default-setup",
        params: { owner: "acme", repo: "widget" }
      })
    ])
  })
})
