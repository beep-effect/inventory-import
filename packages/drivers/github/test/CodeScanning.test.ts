import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"

import { CodeScanning, CodeScanningSetup } from "@beep/github/CodeScanning"
import { RecordedCall } from "@beep/github/GitHubClient"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo, RepoRef } from "@beep/github/Repo"

import { fixtureCase, requestedAt } from "./support/services.ts"

const SETUP_ROUTE = "PATCH /repos/{owner}/{repo}/code-scanning/default-setup"
const LANGUAGES_ROUTE = "GET /repos/{owner}/{repo}/languages"

describe("CodeScanning", () => {
  fixtureCase({
    name: "configure sends only the keys the caller set",
    layer: CodeScanning.layer,
    fixtures: { request: R.singleton(SETUP_ROUTE, Result.succeed({})) },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, CodeScanning | Repo> {
      const scanning = yield* CodeScanning
      yield* scanning.configure({ state: "configured", languages: ["go"] })
      assert.deepStrictEqual(requested, [
        RecordedCall.make({
          kind: "request",
          route: SETUP_ROUTE,
          params: { owner: "acme", repo: "widget", state: "configured", languages: ["go"] }
        })
      ])
    })
  })

  fixtureCase({
    name: "configure sends every key when every key is set",
    layer: CodeScanning.layer,
    fixtures: { request: R.singleton(SETUP_ROUTE, Result.succeed({})) },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, CodeScanning | Repo> {
      const scanning = yield* CodeScanning
      yield* scanning.configure({
        state: "configured",
        languages: ["javascript-typescript"],
        query_suite: "extended",
        threat_model: "remote_and_local",
        runner_type: "labeled",
        runner_label: "big"
      })
      assert.deepStrictEqual(requestedAt(requested, 0).params, {
        owner: "acme",
        repo: "widget",
        state: "configured",
        languages: ["javascript-typescript"],
        query_suite: "extended",
        threat_model: "remote_and_local",
        runner_type: "labeled",
        runner_label: "big"
      })
    })
  })

  fixtureCase({
    name: "languages returns the names, in GitHub's order",
    layer: CodeScanning.layer,
    fixtures: { request: R.singleton(LANGUAGES_ROUTE, Result.succeed({ TypeScript: 12000, Go: 300 })) },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, CodeScanning | Repo> {
      const scanning = yield* CodeScanning
      const languages = yield* scanning.languages
      assert.deepStrictEqual(languages, ["TypeScript", "Go"])
      assert.deepStrictEqual(requestedAt(requested, 0).params, { owner: "acme", repo: "widget" })
    })
  })

  fixtureCase({
    name: "resolves Repo per call, so a scoped override is honoured",
    layer: CodeScanning.layer,
    fixtures: { request: R.singleton(LANGUAGES_ROUTE, Result.succeed({})) },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, CodeScanning | Repo> {
      const scanning = yield* CodeScanning
      yield* scanning.languages
      yield* scanning.languages.pipe(Repo.provide(RepoRef.make({ owner: "other", repo: "thing" })))
      assert.deepStrictEqual(
        A.map(requested, (call) => call.params),
        [
          { owner: "acme", repo: "widget" },
          { owner: "other", repo: "thing" }
        ]
      )
    })
  })
})

describe("CodeScanningSetup", () => {
  it.effect(
    "preserves omitted keys and rejects explicit undefined keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | CodeScanningSetup> {
      const omitted = yield* CodeScanningSetup.decodeEffect({})
      assert.deepStrictEqual<CodeScanningSetup.Encoded>(omitted, {})
      const encoded = yield* CodeScanningSetup.encodeEffect(omitted)
      assert.deepStrictEqual(encoded, {})
      yield* Effect.flip(CodeScanningSetup.decodeUnknownEffect({ runner_label: undefined }))
    })
  )

  it.effect(
    "retains open language and configuration string inputs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const input: CodeScanningSetup.Encoded = {
        state: "configured",
        languages: ["future-language"],
        query_suite: "future-suite",
        threat_model: "future-model",
        runner_type: "future-runner",
        runner_label: "custom runner"
      }
      const decoded = yield* CodeScanningSetup.decodeEffect(input)
      assert.deepStrictEqual<CodeScanningSetup.Encoded>(decoded, input)
      const encoded = yield* CodeScanningSetup.encodeEffect(decoded)
      assert.deepStrictEqual(encoded, input)
    })
  )
})
