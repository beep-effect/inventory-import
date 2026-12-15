import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ConcludeCheckRun } from "@beep/github/CheckRun"
import {
  Annotation,
  CheckRun,
  CheckRunCorrelationOptions,
  CheckRunNativeIdentity,
  CheckRunOutput,
  CheckRunRef,
  CheckRunVerdict
} from "@beep/github/CheckRun"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo, RepoRef } from "@beep/github/Repo"

import { fcRuns } from "./support/fcRuns.ts"
import type { ScriptedFetch } from "./support/fixtures.ts"
import { defectMessage } from "./support/fixtures.ts"
import { assertFailsWith, callAt, resourceCase, sentBody, toJsonText, viaJson } from "./support/services.ts"

const STUB_REPO = RepoRef.make({ owner: "acme", repo: "widget" })
const none = CheckRunCorrelationOptions.empty
const output = CheckRunOutput.make({ title: "lint", summary: "passed" })
const ref = CheckRunRef.make({ id: 3, name: "lint", url: "stub", status: "completed" })
const success = CheckRunVerdict.make({ conclusion: "success" })

describe("CheckRun test double", () => {
  it.effect(
    "every unstubbed member names the missing override when it runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const service = CheckRun.makeTest()
      const create = yield* service.create("lint", "sha", none).pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(create, /CheckRun.makeTest: create/)
      const get = yield* service.get(3).pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(get, /CheckRun.makeTest: get/)
      const update = yield* service.update(3, output).pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(update, /CheckRun.makeTest: update/)
      const complete = yield* service.complete(3, success, none).pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(complete, /CheckRun.makeTest: complete/)
      const bracket = yield* service
        .withCheckRun("lint", "sha", () => Effect.void)
        .pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(bracket, /CheckRun.makeTest: withCheckRun/)
    })
  )

  it.layer(CheckRun.layerTest(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "default layer exposes the fail-loud double",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, CheckRun> {
        const service = yield* CheckRun
        const get = yield* service.get(3).pipe(Repo.provide(STUB_REPO), defectMessage)
        assert.match(get, /CheckRun.makeTest: get/)
      })
    )
  })

  it.layer(
    Layer.merge(
      CheckRun.layerTest({
        create: dual(3, (_name: string, _sha: string, _options: CheckRunCorrelationOptions) => Effect.succeed(ref)),
        get: () => Effect.succeed(ref),
        update: dual(2, (_id: number, _output: CheckRunOutput) => Effect.void),
        complete: dual(
          3,
          (_id: number, _verdict: CheckRunVerdict, _options: CheckRunCorrelationOptions) => Effect.void
        ),
        withCheckRun: dual(
          3,
          <A, E, R>(
            _name: string,
            _sha: string,
            use: (id: number, conclude: ConcludeCheckRun) => Effect.Effect<A, E, R>
          ) => use(3, () => Effect.void)
        )
      }),
      Repo.layer(STUB_REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "all supplied overrides are preserved",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, CheckRun | Repo> {
        const service = yield* CheckRun
        const created = yield* service.create("lint", "sha", none)
        assert.strictEqual(created, ref)
        const got = yield* service.get(3)
        assert.strictEqual(got, ref)
        const updated = yield* service.update(3, output)
        assert.strictEqual(updated, undefined)
        const completed = yield* service.complete(3, success, none)
        assert.strictEqual(completed, undefined)
        const bracketed = yield* service.withCheckRun("lint", "sha", (id) => Effect.succeed(id))
        assert.strictEqual(bracketed, 3)
      })
    )
  })
})

for (const [field, value] of [
  ["id", 1.5],
  ["id", "3"],
  ["name", 42],
  ["status", false],
  ["html_url", 42]
] as const) {
  resourceCase({
    name: `returns typed create/get decode failures for invalid ${field}=${value}`,
    layer: CheckRun.layer,
    replies: [
      { status: 201, body: { id: 3, name: "lint", status: "in_progress", [field]: value } },
      { status: 200, body: { id: 3, name: "lint", status: "completed", [field]: value } }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, CheckRun | Repo> {
      const service = yield* CheckRun
      yield* assertFailsWith({
        effect: service.create("lint", "sha", none),
        kind: "Decode",
        operation: "CheckRun.create"
      })
      yield* assertFailsWith({ effect: service.get(3), kind: "Decode", operation: "CheckRun.get" })
    })
  })
}

resourceCase({
  name: "get defaults missing URLs and output maps annotation fields faithfully",
  layer: CheckRun.layer,
  replies: [
    { status: 200, body: { id: 3, name: "lint", status: "completed", html_url: null } },
    { status: 200, body: {} },
    { status: 200, body: {} }
  ],
  use: Effect.fnUntraced(function* (
    script: ScriptedFetch
  ): Effect.fn.Return<void, GitHubError | S.SchemaError, CheckRun | Repo> {
    const service = yield* CheckRun
    const fetched = yield* service.get(3)
    assert.strictEqual(fetched.url, "")
    assert.strictEqual(fetched.id, 3)
    assert.strictEqual(fetched.status, "completed")
    yield* service.update(
      3,
      CheckRunOutput.make({
        title: output.title,
        summary: output.summary,
        text: "details",
        annotations: [
          Annotation.make({
            path: "a.ts",
            startLine: 1,
            endLine: 2,
            level: "warning",
            message: "first",
            title: "heading"
          }),
          Annotation.make({ path: "b.ts", startLine: 4, endLine: 4, level: "notice", message: "second" })
        ]
      })
    )
    const body = yield* sentBody(callAt(script, 1))
    assert.deepStrictEqual(body, {
      output: {
        title: "lint",
        summary: "passed",
        text: "details",
        annotations: [
          { path: "a.ts", start_line: 1, end_line: 2, annotation_level: "warning", message: "first", title: "heading" },
          { path: "b.ts", start_line: 4, end_line: 4, annotation_level: "notice", message: "second" }
        ]
      }
    })
    yield* service.complete(3, CheckRunVerdict.make({ conclusion: "skipped" }), none)
    const completion = yield* sentBody(callAt(script, 2))
    assert.notProperty(completion, "output")
    assert.propertyVal(completion, "conclusion", "skipped")
  })
})

it.effect.prop(
  "round-trips schema-derived check run references, native identities and correlation through JSON",
  [
    Arbitrary.schema(CheckRunRef),
    Arbitrary.schema(CheckRunNativeIdentity),
    Arbitrary.schema(CheckRunCorrelationOptions)
  ],
  Effect.fnUntraced(function* ([run, identity, correlation]): Effect.fn.Return<void, S.SchemaError> {
    const runAgain = yield* viaJson({ schema: CheckRunRef, value: run })
    const identityAgain = yield* viaJson({ schema: CheckRunNativeIdentity, value: identity })
    const correlationAgain = yield* viaJson({ schema: CheckRunCorrelationOptions, value: correlation })
    assertTrue(CheckRunRef.equivalence(runAgain, run))
    assertTrue(CheckRunNativeIdentity.equivalence(identityAgain, identity))
    assertTrue(CheckRunCorrelationOptions.equivalence(correlationAgain, correlation))
  }),
  { arbitrary: fcRuns(100) }
)

const ownedHead = "0123456789012345678901234567890123456789"
const nativeOwnedRow = {
  id: 41,
  name: "Owner checkpoint",
  status: "completed",
  html_url: "https://example.invalid/check/41",
  app: { id: 456 },
  applicationId: 999,
  head_sha: ownedHead,
  external_id: "owner-release-1",
  conclusion: "success",
  output: { title: "PRIVATE_UNSELECTED_BODY", summary: "PRIVATE_UNSELECTED_BODY" }
}

resourceCase({
  name: "direct and curried creation bind external metadata without claiming idempotency",
  layer: CheckRun.layer,
  replies: [
    { status: 201, body: nativeOwnedRow },
    { status: 201, body: nativeOwnedRow }
  ],
  use: Effect.fnUntraced(function* (
    script: ScriptedFetch
  ): Effect.fn.Return<void, GitHubError | S.SchemaError, CheckRun | Repo> {
    const service = yield* CheckRun
    const options = CheckRunCorrelationOptions.make({ externalId: "owner-release-1" })
    yield* service.create("Owner checkpoint", ownedHead, options)
    const onHead = service.create(ownedHead, options)
    yield* onHead("Owner checkpoint")
    const first = yield* sentBody(callAt(script, 0))
    const second = yield* sentBody(callAt(script, 1))
    assert.propertyVal(first, "external_id", "owner-release-1")
    assert.propertyVal(first, "head_sha", ownedHead)
    assert.deepStrictEqual(first, second)
  })
})

resourceCase({
  name: "native identity uses the same response App and drops unselected output",
  layer: CheckRun.layer,
  replies: [{ status: 200, body: nativeOwnedRow }],
  use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError | S.SchemaError, CheckRun | Repo> {
    const service = yield* CheckRun
    const result = yield* service.get(41)
    assert.deepStrictEqual(
      result.nativeIdentity,
      CheckRunNativeIdentity.make({
        applicationId: 456,
        headSha: ownedHead,
        externalId: "owner-release-1",
        conclusion: "success"
      })
    )
    const serialized = yield* toJsonText({ schema: CheckRunRef, value: result })
    assert.isFalse(Str.includes("PRIVATE_UNSELECTED_BODY")(serialized))
  })
})

resourceCase({
  name: "malformed native identity is a typed decode failure",
  layer: CheckRun.layer,
  replies: [{ status: 200, body: { ...nativeOwnedRow, head_sha: "short" } }],
  use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, CheckRun | Repo> {
    const service = yield* CheckRun
    yield* assertFailsWith({ effect: service.get(41), kind: "Decode", operation: "CheckRun.get" })
  })
})

resourceCase({
  name: "release and revocation correlate the same native run in direct and curried calls",
  layer: CheckRun.layer,
  replies: [
    { status: 200, body: {} },
    { status: 200, body: {} }
  ],
  use: Effect.fnUntraced(function* (
    script: ScriptedFetch
  ): Effect.fn.Return<void, GitHubError | S.SchemaError, CheckRun | Repo> {
    const service = yield* CheckRun
    yield* service.complete(41, success, CheckRunCorrelationOptions.make({ externalId: "release-1" }))
    const revoke = service.complete(
      CheckRunVerdict.make({ conclusion: "failure" }),
      CheckRunCorrelationOptions.make({ externalId: "revoke-2" })
    )
    yield* revoke(41)
    const released = yield* sentBody(callAt(script, 0))
    const revoked = yield* sentBody(callAt(script, 1))
    assert.strictEqual(callAt(script, 0).path, "/repos/acme/widget/check-runs/41")
    assert.strictEqual(callAt(script, 1).path, "/repos/acme/widget/check-runs/41")
    assert.propertyVal(released, "external_id", "release-1")
    assert.propertyVal(released, "conclusion", "success")
    assert.propertyVal(revoked, "external_id", "revoke-2")
    assert.propertyVal(revoked, "conclusion", "failure")
  })
})
