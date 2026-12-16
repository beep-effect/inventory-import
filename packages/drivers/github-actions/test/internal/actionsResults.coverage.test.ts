import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { UnknownValue } from "@beep/schema/Wire"

import {
  BackendIds,
  RESULTS_URL,
  RUNTIME_TOKEN,
  ResultsBackend,
  backendIdsFrom,
  misconfiguredDetail,
  resultsBackend
} from "../../src/internal/actionsResults.ts"
import { fcRuns } from "../support/fcRuns.ts"

// An unsigned runtime token carrying the given claims.
const tokenOf = (claims: unknown): Effect.Effect<string, S.SchemaError> =>
  Effect.map(UnknownValue.FromJson.encodeEffect(claims), (text) => `e30.${Base64Url.encode(text)}.sig`)

it.layer(MemoryFileSystem.layer, { timeout: "30 seconds" })((it) => {
  it.effect(
    "rejects unreadable claims and malformed scope entries precisely",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const claims of [null, [], {}, { scp: 1 }]) {
        const token = yield* tokenOf(claims)
        assertFailure(backendIdsFrom(token), "the runtime token carries no `scp` claim")
      }
      for (const scope of [
        "Actions.Results",
        "Actions.Results:run",
        "Actions.Results::job",
        "Actions.Results:run:",
        "Actions.Results:run:job:extra"
      ]) {
        const token = yield* tokenOf({ scp: scope })
        assertFailure(backendIdsFrom(token), `the runtime token's Actions.Results scope is malformed: "${scope}"`)
      }
      const unrelated = yield* tokenOf({ scp: "unrelated" })
      assertFailure(backendIdsFrom(unrelated), "the runtime token carries no `Actions.Results` scope")
      const surrounded = yield* tokenOf({ scp: "unrelated Actions.Results:run:job trailing" })
      assertSuccess(
        backendIdsFrom(surrounded),
        BackendIds.make({ workflowRunBackendId: "run", workflowJobRunBackendId: "job" })
      )
    })
  )
  it.effect(
    "reads missing variables independently and normalizes an existing trailing slash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string, FileSystem.FileSystem> {
      for (const [values, missing] of [
        [{}, RESULTS_URL],
        [{ ACTIONS_RESULTS_URL: "https://example/" }, RUNTIME_TOKEN]
      ] as const) {
        const env = yield* ActionEnvironment.makeTest(values)
        const result = yield* resultsBackend(env).pipe(Effect.result)
        assertFailure(result, missing)
      }
      const env = yield* ActionEnvironment.makeTest({
        ACTIONS_RESULTS_URL: "https://example/",
        ACTIONS_RUNTIME_TOKEN: "bad"
      })
      const backend = yield* resultsBackend(env)
      assert.strictEqual(backend.baseUrl, "https://example/")
      assert.strictEqual(misconfiguredDetail("cache")(RESULTS_URL), misconfiguredDetail(RESULTS_URL, "cache"))
    })
  )
})

it.effect(
  "backend schemas preserve plain objects, redacted tokens, and both scope outcomes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const ids = BackendIds.make({ workflowRunBackendId: "", workflowJobRunBackendId: "job" })
    const decodedIds = yield* S.decodeEffect(BackendIds)(ids)
    assert.deepStrictEqual(decodedIds, ids)
    const encodedIds = yield* S.encodeEffect(BackendIds)(ids)
    assert.deepStrictEqual(encodedIds, ids)
    assert.isFalse(S.is(BackendIds)({ workflowRunBackendId: "run" }))
    assert.isFalse(S.is(BackendIds)({ workflowRunBackendId: 1, workflowJobRunBackendId: "job" }))
    for (const backendIds of [Result.succeed(ids), Result.fail("no scope")]) {
      const backend = { baseUrl: "", token: Redacted.make("token"), backendIds } satisfies ResultsBackend.Encoded
      const decoded = yield* S.decodeEffect(ResultsBackend)(backend)
      assert.deepStrictEqual(decoded, ResultsBackend.make(backend))
      assert.strictEqual(Redacted.value(decoded.token), "token")
      const encoded = yield* S.encodeEffect(ResultsBackend)(ResultsBackend.make(decoded))
      assert.isTrue(S.is(ResultsBackend)(encoded))
    }
    assert.isFalse(
      S.is(ResultsBackend)({ baseUrl: "https://example/", token: "token", backendIds: Result.succeed(ids) })
    )
    assert.isFalse(S.is(ResultsBackend)({ baseUrl: "https://example/", token: Redacted.make("token") }))
  })
)

describe("BackendIds codec property", () => {
  it.effect.prop(
    "BackendIds round-trips through its codec",
    [Arbitrary.schema(BackendIds)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(BackendIds)(value)
      const decoded = yield* S.decodeEffect(BackendIds)(encoded)
      assert.deepStrictEqual(decoded, value)
    }),
    { arbitrary: fcRuns(100) }
  )
})
