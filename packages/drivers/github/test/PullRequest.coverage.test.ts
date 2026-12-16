import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GitHubError } from "@beep/github/GitHubError"
import type { GitHubGraphQlError } from "@beep/github/GraphQL"
import type { PullRequestShape } from "@beep/github/PullRequest"
import { PullRequest, PullRequestInfo, UpsertedPullRequest } from "@beep/github/PullRequest"
import { Repo } from "@beep/github/Repo"
import { PageOptions } from "@beep/github/Rest"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import type { Recorded, ScriptedFetch } from "./support/fixtures.ts"
import { defectMessage } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { callAt, resourceCase, sentBody } from "./support/services.ts"

const info = PullRequestInfo.make({
  number: 7,
  nodeId: "PR_7",
  url: "web",
  title: "Fix",
  state: "open",
  head: "fix",
  headSha: "abc",
  base: "main",
  baseSha: "def",
  draft: false,
  merged: false,
  mergedAt: O.none()
})
const raw = {
  number: 7,
  node_id: "PR_7",
  html_url: "web",
  title: "Fix",
  state: "open",
  head: { ref: "fix", sha: "abc" },
  base: { ref: "main", sha: "def" }
}
const input = { title: "Fix", head: "fix", base: "main" }
const page = PageOptions.make({ perPage: 3, maxPages: 1 })

// A request with no parameters left for its body sends none, or an empty one for PATCH and PUT, as octokit does; it
// reads as the empty object it stands for.
const bodyOf = (call: Recorded): Effect.Effect<R.ReadonlyRecord<string, unknown>, S.SchemaError> =>
  P.isUndefined(call.body) || Str.isEmpty(call.body) ? Effect.succeed(R.empty<string, unknown>()) : sentBody(call)

const textOf = (value: unknown): string => (P.isString(value) ? value : "")

/** Every error a pull-request operation can fail with. */
type PullRequestError = GitHubError | GitHubGraphQlError

const assertUnstubbed = Effect.fnUntraced(function* (
  service: PullRequestShape
): Effect.fn.Return<void, Exit.Exit<unknown, PullRequestError> | S.SchemaError> {
  const inRepo = Repo.provide(REPO)
  const calls: ReadonlyArray<readonly [string, Effect.Effect<unknown, PullRequestError, Repo>]> = [
    ["get", service.get(7)],
    ["list", service.list()],
    ["listFiles", service.listFiles(7, {})],
    ["listAssociatedWithCommit", service.listAssociatedWithCommit("abc", {})],
    ["create", service.create(input)],
    ["update", service.update(7, {})],
    ["upsert", service.upsert(input)],
    ["merge", service.merge(7, {})],
    ["addLabels", service.addLabels(7, [])],
    ["requestReviewers", service.requestReviewers(7, {})],
    ["setAutoMerge", service.setAutoMerge(info, "Off")]
  ]
  for (const [name, call] of calls) {
    const message = yield* call.pipe(inRepo, defectMessage)
    assert.include(message, `PullRequest.makeTest: ${name}() was called but not stubbed`)
  }
})

describe("PullRequest coverage", () => {
  it.effect(
    "unstubbed members of makeTest name themselves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      yield* assertUnstubbed(PullRequest.makeTest())
    })
  )

  it.layer(PullRequest.layerTest(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "unstubbed members of layerTest name themselves",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, PullRequest> {
        const service = yield* PullRequest
        yield* assertUnstubbed(service)
      })
    )
  })

  it.effect(
    "every override is retained",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PullRequestError> {
      const stub = PullRequest.makeTest({
        get: () => Effect.succeed(info),
        list: () => Effect.succeed([info]),
        listFiles: dual(2, (_number: number, _options: object) => Effect.succeed([])),
        listAssociatedWithCommit: dual(2, (_sha: string, _options: object) => Effect.succeed([info])),
        create: () => Effect.succeed(info),
        update: dual(2, (_number: number, _patch: object) => Effect.succeed(info)),
        upsert: () => Effect.succeed(UpsertedPullRequest.make({ pullRequest: info, created: true })),
        merge: dual(2, (_number: number, _options: object) => Effect.succeed("sha")),
        addLabels: dual(2, (_number: number, _labels: ReadonlyArray<string>) => Effect.void),
        requestReviewers: dual(2, (_number: number, _reviewers: object) => Effect.void),
        setAutoMerge: dual(2, (_pullRequest: PullRequestInfo, _method: string) => Effect.void)
      })
      const inRepo = Repo.provide(REPO)
      const got = yield* inRepo(stub.get(7))
      assert.deepStrictEqual(got, info)
      const listed = yield* inRepo(stub.list())
      assert.deepStrictEqual(listed, [info])
      const files = yield* inRepo(stub.listFiles(7, {}))
      assert.deepStrictEqual(files, [])
      const associated = yield* inRepo(stub.listAssociatedWithCommit("abc", {}))
      assert.deepStrictEqual(associated, [info])
      const created = yield* inRepo(stub.create(input))
      assert.deepStrictEqual(created, info)
      const updated = yield* inRepo(stub.update(7, {}))
      assert.deepStrictEqual(updated, info)
      const upserted = yield* inRepo(stub.upsert(input))
      assert.deepStrictEqual(upserted, UpsertedPullRequest.make({ pullRequest: info, created: true }))
      const merged = yield* inRepo(stub.merge(7, {}))
      assert.strictEqual(merged, "sha")
      const labelled = yield* inRepo(stub.addLabels(7, []))
      assert.strictEqual(labelled, undefined)
      const requested = yield* inRepo(stub.requestReviewers(7, {}))
      assert.strictEqual(requested, undefined)
      const autoMerge = yield* inRepo(stub.setAutoMerge(info, "Off"))
      assert.strictEqual(autoMerge, undefined)
    })
  )

  it.layer(
    Layer.mergeAll(
      PullRequest.layerTest({
        merge: dual(2, (_number: number, _options: object) => Effect.succeed("layer-sha"))
      }),
      Repo.layer(REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "layerTest forwards supplied overrides",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
        const service = yield* PullRequest
        const merged = yield* service.merge(7, {})
        assert.strictEqual(merged, "layer-sha")
      })
    )
  })

  resourceCase({
    name: "projects REST responses and sends only present parameters",
    layer: PullRequest.layer,
    replies: [
      { status: 200, body: raw },
      {
        status: 200,
        body: {
          ...raw,
          state: "closed",
          draft: true,
          merged: false,
          merged_at: "2024-01-02T00:00:00Z",
          body: "",
          merge_commit_sha: "merge-sha"
        }
      },
      { status: 200, body: { ...raw, merged_at: "2024-01-02T00:00:00Z" } },
      { status: 200, body: { ...raw, merged_at: "invalid" } },
      { status: 200, body: [raw] },
      { status: 200, body: [raw] },
      { status: 200, body: [raw] },
      { status: 200, body: [{ filename: "a.ts", status: "modified", additions: 1, deletions: 2, changes: 3 }] },
      { status: 200, body: [] },
      { status: 200, body: [raw] },
      { status: 200, body: [] },
      { status: 201, body: raw },
      { status: 201, body: raw },
      { status: 200, body: raw },
      { status: 200, body: raw },
      { status: 200, body: [] },
      { status: 201, body: raw },
      { status: 200, body: [raw] },
      { status: 200, body: raw },
      { status: 200, body: { sha: "merged-sha", merged: true, message: "merged" } },
      { status: 200, body: { sha: "merged-sha", merged: true, message: "merged" } },
      { status: 200, body: [] },
      { status: 201, body: raw },
      { status: 201, body: raw },
      { status: 200, body: { data: {} } },
      { status: 200, body: { data: {} } }
    ],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, unknown, PullRequest | Repo> {
      const service = yield* PullRequest
      const got = yield* service.get(7)
      assert.deepStrictEqual(got, info)
      const closed = yield* service.get(7)
      assert.strictEqual(closed.state, "closed")
      assert.strictEqual(closed.draft, true)
      assert.strictEqual(closed.merged, false)
      assert.strictEqual(closed.body, "")
      assert.strictEqual(closed.mergeCommitSha, "merge-sha")
      assertSome(closed.mergedAt, DateTime.makeUnsafe("2024-01-02T00:00:00Z"))
      const mergedByTimestamp = yield* service.get(7)
      assert.isTrue(mergedByTimestamp.merged)
      const invalid = yield* Effect.flip(service.get(7))
      assert.strictEqual(invalid.kind, "Decode")

      const listed = yield* service.list()
      assert.deepStrictEqual(listed, [info])
      assert.isFalse(script.queryOf(4).has("head"))
      assert.isFalse(script.queryOf(4).has("base"))
      assert.isFalse(script.queryOf(4).has("state"))
      const filtered = yield* service.list({ head: "fix", base: "main", state: "closed", page })
      assert.deepStrictEqual(filtered, [info])
      assert.strictEqual(script.queryOf(5).get("head"), "acme:fix")
      assert.strictEqual(script.queryOf(5).get("base"), "main")
      assert.strictEqual(script.queryOf(5).get("state"), "closed")
      assert.strictEqual(script.queryOf(5).get("per_page"), "3")
      yield* service.list({ head: "fork:fix" })
      assert.strictEqual(script.queryOf(6).get("head"), "fork:fix")

      const files = yield* service.listFiles(7, {})
      assert.deepStrictEqual(
        A.map(files, (file) => file.path),
        ["a.ts"]
      )
      const boundedFiles = yield* service.listFiles(7, { page })
      assert.deepStrictEqual(boundedFiles, [])
      assert.strictEqual(script.queryOf(8).get("per_page"), "3")
      const associated = yield* service.listAssociatedWithCommit("abc", {})
      assert.deepStrictEqual(associated, [info])
      const boundedAssociated = yield* service.listAssociatedWithCommit("abc", { page })
      assert.deepStrictEqual(boundedAssociated, [])
      assert.strictEqual(script.queryOf(10).get("per_page"), "3")

      const created = yield* service.create(input)
      assert.deepStrictEqual(created, info)
      const createBody = yield* bodyOf(callAt(script, 11))
      assert.deepStrictEqual(createBody, input)
      const createdWithAll = yield* service.create({ ...input, body: "", draft: false })
      assert.deepStrictEqual(createdWithAll, info)
      const createAllBody = yield* bodyOf(callAt(script, 12))
      assert.deepStrictEqual(createAllBody, { title: "Fix", head: "fix", base: "main", body: "", draft: false })

      yield* service.update(7, {})
      const emptyPatch = yield* bodyOf(callAt(script, 13))
      assert.deepStrictEqual(emptyPatch, {})
      yield* service.update(7, { title: "New", body: "", state: "closed", base: "next" })
      const fullPatch = yield* bodyOf(callAt(script, 14))
      assert.deepStrictEqual(fullPatch, { title: "New", body: "", state: "closed", base: "next" })

      const opened = yield* service.upsert(input)
      assert.deepStrictEqual(opened, UpsertedPullRequest.make({ pullRequest: info, created: true }))
      const refreshed = yield* service.upsert({ ...input, body: "Notes", draft: true })
      assert.deepStrictEqual(refreshed, UpsertedPullRequest.make({ pullRequest: info, created: false }))
      const refreshBody = yield* bodyOf(callAt(script, 18))
      assert.deepStrictEqual(refreshBody, { title: "Fix", body: "Notes" })

      const merged = yield* service.merge(7, {})
      assert.strictEqual(merged, "merged-sha")
      const mergeBody = yield* bodyOf(callAt(script, 19))
      assert.deepStrictEqual(mergeBody, {})
      const squashed = yield* service.merge(7, { method: "squash", commitTitle: "Title", commitMessage: "Message" })
      assert.strictEqual(squashed, "merged-sha")
      const squashBody = yield* bodyOf(callAt(script, 20))
      assert.deepStrictEqual(squashBody, { merge_method: "squash", commit_title: "Title", commit_message: "Message" })

      yield* service.addLabels(7, ["bug"])
      const labelBody = yield* bodyOf(callAt(script, 21))
      assert.deepStrictEqual(labelBody, { labels: ["bug"] })
      yield* service.requestReviewers(7, {})
      const noReviewers = yield* bodyOf(callAt(script, 22))
      assert.deepStrictEqual(noReviewers, {})
      yield* service.requestReviewers(7, { users: ["alice"], teams: ["core"] })
      const reviewers = yield* bodyOf(callAt(script, 23))
      assert.deepStrictEqual(reviewers, { reviewers: ["alice"], team_reviewers: ["core"] })

      yield* service.setAutoMerge(info, "Off")
      const disabled = yield* bodyOf(callAt(script, 24))
      assert.deepStrictEqual(disabled["variables"], { pullRequestId: "PR_7" })
      assert.match(textOf(disabled["query"]), /disablePullRequestAutoMerge/)
      yield* service.setAutoMerge(info, "rebase")
      const enabled = yield* bodyOf(callAt(script, 25))
      assert.deepStrictEqual(enabled["variables"], { pullRequestId: "PR_7", mergeMethod: "REBASE" })
      assertNone(info.mergedAt)
    })
  })
})

roundTrips({ name: "UpsertedPullRequest", schema: UpsertedPullRequest })
