import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"
import type * as S from "effect/Schema"

import type { GitHubError } from "@beep/github/GitHubError"
import type { PullRequestCommentShape } from "@beep/github/PullRequestComment"
import { CommentMarker, CommentRecord, PullRequestComment } from "@beep/github/PullRequestComment"
import { Repo } from "@beep/github/Repo"
import { PageOptions } from "@beep/github/Rest"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import type { ScriptedFetch } from "./support/fixtures.ts"
import { defectMessage } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { callAt, resourceCase, sentBody } from "./support/services.ts"

const marker = CommentMarker.make({ namespace: "ci", key: "report" })
const record = CommentRecord.make({ id: 42, body: "report", url: "web" })

const assertUnstubbed = Effect.fnUntraced(function* (
  service: PullRequestCommentShape
): Effect.fn.Return<void, Exit.Exit<CommentRecord | O.Option<CommentRecord> | void, GitHubError> | S.SchemaError> {
  const inRepo = Repo.provide(REPO)
  const create = yield* service.create(7, "body").pipe(inRepo, defectMessage)
  assert.include(create, "PullRequestComment.makeTest: create() was called but not stubbed")
  const upsert = yield* service.upsert(7, marker, "body").pipe(inRepo, defectMessage)
  assert.include(upsert, "PullRequestComment.makeTest: upsert() was called but not stubbed")
  const find = yield* service.find(7, marker, {}).pipe(inRepo, defectMessage)
  assert.include(find, "PullRequestComment.makeTest: find() was called but not stubbed")
  const remove = yield* service.remove(42).pipe(inRepo, defectMessage)
  assert.include(remove, "PullRequestComment.makeTest: remove() was called but not stubbed")
})

describe("PullRequestComment coverage", () => {
  it.effect(
    "every unstubbed member of makeTest identifies itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      yield* assertUnstubbed(PullRequestComment.makeTest())
    })
  )

  it.layer(PullRequestComment.layerTest(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "every unstubbed member of layerTest identifies itself",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, PullRequestComment> {
        const service = yield* PullRequestComment
        yield* assertUnstubbed(service)
      })
    )
  })

  it.layer(
    Layer.mergeAll(
      PullRequestComment.layerTest({
        create: dual(2, (issue: number, body: string) =>
          Effect.succeed(CommentRecord.make({ id: issue, body, url: "web" }))
        ),
        upsert: dual(3, (issue: number, suppliedMarker: CommentMarker, body: string) =>
          Effect.succeed(CommentRecord.make({ id: issue, body: `${body}\n\n${suppliedMarker.html}`, url: "web" }))
        ),
        find: dual(3, (_issue: number, _marker: CommentMarker, _options: object) => Effect.succeedSome(record)),
        remove: () => Effect.void
      }),
      Repo.layer(REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "layerTest retains every supplied override and its arguments",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, PullRequestComment | Repo> {
        const service = yield* PullRequestComment
        const created = yield* service.create(7, "new")
        assert.deepStrictEqual(created, CommentRecord.make({ id: 7, body: "new", url: "web" }))
        const upserted = yield* service.upsert(7, marker, "new")
        assert.deepStrictEqual(upserted, CommentRecord.make({ id: 7, body: `new\n\n${marker.html}`, url: "web" }))
        const found = yield* service.find(7, marker, {})
        assertSome(found, record)
        const removed = yield* service.remove(42)
        assert.strictEqual(removed, undefined)
      })
    )
  })

  resourceCase({
    name: "normalizes absent bodies, searches markers, and creates or updates sticky comments",
    layer: PullRequestComment.layer,
    replies: [
      { status: 201, body: { id: 42, html_url: "web", body: null } },
      {
        status: 200,
        body: [
          { id: 1, html_url: "web" },
          { id: 42, html_url: "web", body: `old\n\n${marker.html}` }
        ]
      },
      { status: 200, body: [] },
      { status: 200, body: [] },
      { status: 201, body: { id: 42, html_url: "web", body: `new\n\n${marker.html}` } },
      { status: 200, body: [{ id: 42, html_url: "web", body: `old\n\n${marker.html}` }] },
      { status: 200, body: { id: 42, html_url: "web", body: `updated\n\n${marker.html}` } },
      { status: 204 }
    ],
    use: Effect.fnUntraced(function* (
      script: ScriptedFetch
    ): Effect.fn.Return<void, unknown, PullRequestComment | Repo> {
      const service = yield* PullRequestComment
      const created = yield* service.create(7, "text")
      assert.deepStrictEqual(created, CommentRecord.make({ id: 42, body: "", url: "web" }))
      const bounded = yield* service.find(7, marker, { page: PageOptions.make({ perPage: 3, maxPages: 1 }) })
      assertSome(bounded, CommentRecord.make({ id: 42, body: `old\n\n${marker.html}`, url: "web" }))
      assert.strictEqual(script.queryOf(1).get("per_page"), "3")
      const missing = yield* service.find(7, marker, {})
      assertNone(missing)
      const opened = yield* service.upsert(7, marker, "new")
      assert.deepStrictEqual(opened, CommentRecord.make({ id: 42, body: `new\n\n${marker.html}`, url: "web" }))
      const updated = yield* service.upsert(7, marker, "updated")
      assert.deepStrictEqual(updated, CommentRecord.make({ id: 42, body: `updated\n\n${marker.html}`, url: "web" }))
      const removed = yield* service.remove(42)
      assert.strictEqual(removed, undefined)
      assert.deepStrictEqual(
        A.map(script.calls, (call) => [call.method, call.path]),
        [
          ["POST", "/repos/acme/widget/issues/7/comments"],
          ["GET", "/repos/acme/widget/issues/7/comments"],
          ["GET", "/repos/acme/widget/issues/7/comments"],
          ["GET", "/repos/acme/widget/issues/7/comments"],
          ["POST", "/repos/acme/widget/issues/7/comments"],
          ["GET", "/repos/acme/widget/issues/7/comments"],
          ["PATCH", "/repos/acme/widget/issues/comments/42"],
          ["DELETE", "/repos/acme/widget/issues/comments/42"]
        ]
      )
      const createBody = yield* sentBody(callAt(script, 0))
      assert.deepStrictEqual(createBody, { body: "text" })
      const openBody = yield* sentBody(callAt(script, 4))
      assert.deepStrictEqual(openBody, { body: `new\n\n${marker.html}` })
      const updateBody = yield* sentBody(callAt(script, 6))
      assert.deepStrictEqual(updateBody, { body: `updated\n\n${marker.html}` })
    })
  })
})

roundTrips({ name: "CommentRecord", schema: CommentRecord })
