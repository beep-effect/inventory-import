import { assert, describe } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import { GitHubError } from "@beep/github/GitHubError"
import type { PullRequestCommentShape } from "@beep/github/PullRequestComment"
import { CommentMarker, CommentRecord, PullRequestComment } from "@beep/github/PullRequestComment"
import type { Repo } from "@beep/github/Repo"

import type { Reply, ScriptedFetch } from "./support/fixtures.ts"
import { callAt, resourceCase } from "./support/services.ts"

const marker = CommentMarker.make({ namespace: "ci", key: "report" })
const valid = { id: 42, body: marker.html, html_url: "https://example.test/comments/42" }

interface DecodeCase {
  readonly operation: string
  readonly replies: (malformed: unknown) => ReadonlyArray<Reply>
  readonly run: (comments: PullRequestCommentShape) => Effect.Effect<unknown, GitHubError, Repo>
  readonly calls: number
}

const operations: ReadonlyArray<DecodeCase> = [
  {
    operation: "create",
    replies: (malformed) => [{ status: 201, body: malformed }],
    run: (comments) => comments.create(1, "report"),
    calls: 1
  },
  {
    operation: "find",
    replies: (malformed) => [{ status: 200, body: [malformed] }],
    run: (comments) => comments.find(1, marker, {}),
    calls: 1
  },
  {
    operation: "upsert",
    replies: (malformed) => [
      { status: 200, body: [valid] },
      { status: 200, body: malformed }
    ],
    run: (comments) => comments.upsert(1, marker, "report"),
    calls: 2
  }
]

const malformations: ReadonlyArray<readonly [string, unknown]> = [
  ["body", { ...valid, body: {} }],
  ["id", { ...valid, id: 1.5 }],
  ["url", { ...valid, html_url: null }]
]

describe("PullRequestComment.remove success value", () => {
  resourceCase({
    name: "returns undefined after HTTP 204",
    layer: PullRequestComment.layer,
    replies: [{ status: 204 }],
    use: Effect.fnUntraced(function* (
      script: ScriptedFetch
    ): Effect.fn.Return<void, GitHubError, PullRequestComment | Repo> {
      const comments = yield* PullRequestComment
      const value = yield* comments.remove(42)
      assert.strictEqual(value, undefined)
      assert.strictEqual(script.count(), 1)
      const call = callAt(script, 0)
      assert.strictEqual(call.method, "DELETE")
      assert.strictEqual(call.path, "/repos/acme/widget/issues/comments/42")
    })
  })
})

describe("PullRequestComment response decoding", () => {
  for (const decodeCase of operations) {
    for (const [field, malformed] of malformations) {
      resourceCase({
        name: `${decodeCase.operation} reports malformed ${field} as a typed decode failure`,
        layer: PullRequestComment.layer,
        replies: decodeCase.replies(malformed),
        use: Effect.fnUntraced(function* (
          script: ScriptedFetch
        ): Effect.fn.Return<void, void, PullRequestComment | Repo> {
          const comments = yield* PullRequestComment
          const error = yield* decodeCase.run(comments).pipe(Effect.asVoid, Effect.flip)
          assert.instanceOf(error, GitHubError)
          assert.strictEqual(error.kind, "Decode")
          assert.strictEqual(error.operation, `PullRequestComment.${decodeCase.operation}`)
          assert.strictEqual(script.count(), decodeCase.calls)
        })
      })
    }
  }

  resourceCase({
    name: "validates an unmarked comment before searching for a later marker",
    layer: PullRequestComment.layer,
    replies: [{ status: 200, body: [{ ...valid, body: "unmarked", id: 1.5 }, valid] }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, PullRequestComment | Repo> {
      const comments = yield* PullRequestComment
      const error = yield* Effect.flip(comments.find(1, marker, {}))
      assert.strictEqual(error.kind, "Decode")
      assert.strictEqual(error.operation, "PullRequestComment.find")
    })
  })

  resourceCase({
    name: "preserves the empty body default and finds the first marked comment in order",
    layer: PullRequestComment.layer,
    replies: [
      { status: 201, body: { ...valid, body: null } },
      { status: 200, body: [{ id: 1, html_url: "empty" }, valid, { ...valid, id: 43 }] }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, PullRequestComment | Repo> {
      const comments = yield* PullRequestComment
      const created = yield* comments.create(1, "report")
      assert.strictEqual(created.body, "")
      const found = yield* comments.find(1, marker, {})
      assertSome(found, CommentRecord.make({ id: 42, body: marker.html, url: valid.html_url }))
    })
  })
})
