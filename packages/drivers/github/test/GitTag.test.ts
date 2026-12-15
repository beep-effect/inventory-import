import { assert, describe } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as S from "effect/Schema"

import type { GitHubError } from "@beep/github/GitHubError"
import { GitTag, TagRef } from "@beep/github/GitTag"
import type { Repo } from "@beep/github/Repo"

import { callAt, resourceCase, sentBody } from "./support/services.ts"

describe("GitTag.remove success value", () => {
  resourceCase({
    name: "returns nothing after HTTP 204",
    layer: GitTag.layer,
    replies: [{ status: 204 }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tags = yield* GitTag
      const value = yield* tags.remove("refs/tags/v1.2.3")
      assert.isUndefined(value)
      assert.strictEqual(script.count(), 1)
      assert.strictEqual(callAt(script, 0).method, "DELETE")
      assert.strictEqual(callAt(script, 0).path, "/repos/acme/widget/git/refs/tags/v1.2.3")
    })
  })
})

describe("GitTag.list response decoding", () => {
  for (const [field, malformed] of [
    ["empty name", { name: "", commit: { sha: "abc" } }],
    ["non-string name", { name: 42, commit: { sha: "abc" } }],
    ["sha", { name: "v1.0.0", commit: { sha: null } }],
    ["null commit", { name: "other", commit: null }],
    ["missing commit", { name: "other" }],
    ["null entry", null]
  ] as const) {
    for (const prefix of [undefined, "v"]) {
      resourceCase({
        name: `reports malformed ${field} ${P.isUndefined(prefix) ? "without" : "with"} a prefix as a typed failure`,
        layer: GitTag.layer,
        replies: [{ status: 200, body: [malformed] }],
        use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitTag | Repo> {
          const tags = yield* GitTag
          const error = yield* Effect.flip(tags.list({ prefix }))
          assert.strictEqual(error.kind, "Decode")
          assert.strictEqual(error.operation, "GitTag.list")
        })
      })
    }
  }

  resourceCase({
    name: "preserves tag order and applies the requested prefix",
    layer: GitTag.layer,
    replies: [
      {
        status: 200,
        body: [
          { name: "v2.0.0", commit: { sha: "two" } },
          { name: "other", commit: { sha: "other" } },
          { name: "v1.0.0", commit: { sha: "one" } }
        ]
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tags = yield* GitTag
      const value = yield* tags.list({ prefix: "v" })
      assert.deepStrictEqual(value, [
        TagRef.make({ tag: "v2.0.0", sha: "two" }),
        TagRef.make({ tag: "v1.0.0", sha: "one" })
      ])
    })
  })
})

describe("GitTag.latestSemver response decoding", () => {
  for (const [field, malformed] of [
    ["name", { name: 42, commit: { sha: "abc" } }],
    ["null SHA", { name: "v1.0.0", commit: { sha: null } }],
    ["missing commit", { name: "v1.0.0" }]
  ] as const) {
    resourceCase({
      name: `reports malformed ${field} as a typed failure`,
      layer: GitTag.layer,
      replies: [{ status: 200, body: [malformed] }],
      use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitTag | Repo> {
        const tags = yield* GitTag
        const error = yield* Effect.flip(tags.latestSemver({ prefix: "v" }))
        assert.strictEqual(error.kind, "Decode")
        assert.strictEqual(error.operation, "GitTag.latestSemver")
      })
    })
  }

  resourceCase({
    name: "skips unchecked SHAs for excluded and non-winning candidates while selecting in one pass",
    layer: GitTag.layer,
    replies: [
      {
        status: 200,
        body: [
          { name: "other@9.0.0" },
          { name: "v" },
          { name: "vnot-a-version" },
          { name: "v9.0.0-rc.1", commit: null },
          { name: "v2.0.0", commit: { sha: "two" } },
          { name: "v1.0.0", commit: null },
          { name: "v2.0.0" },
          { name: "v3.0.0", commit: { sha: "three" } }
        ]
      }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tags = yield* GitTag
      const latest = yield* tags.latestSemver({ prefix: "v" })
      assertSome(
        O.map(latest, (tag) => ({ tag: tag.tag, sha: tag.sha, version: tag.version.toString() })),
        { tag: "v3.0.0", sha: "three", version: "3.0.0" }
      )
      assert.strictEqual(script.count(), 1)
    })
  })
})

describe("GitTag.upsert normalization", () => {
  for (const exists of [false, true]) {
    resourceCase({
      name: `normalizes tags/tags/foo once when ${exists ? "resetting an existing tag" : "creating a tag"}`,
      layer: GitTag.layer,
      replies: exists
        ? [
            { status: 422, body: { message: "Reference already exists", errors: [{ code: "already_exists" }] } },
            { status: 200, body: {} }
          ]
        : [{ status: 201, body: {} }],
      use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, GitTag | Repo> {
        const tags = yield* GitTag
        yield* tags.upsert("tags/tags/foo", "abc")
        assert.strictEqual(callAt(script, 0).method, "POST")
        const created = yield* sentBody(callAt(script, 0))
        assert.deepStrictEqual(created, { ref: "refs/tags/tags/foo", sha: "abc" })
        assert.strictEqual(script.count(), exists ? 2 : 1)
        if (exists) {
          assert.strictEqual(callAt(script, 1).method, "PATCH")
          assert.strictEqual(callAt(script, 1).path, "/repos/acme/widget/git/refs/tags/tags/foo")
          const reset = yield* sentBody(callAt(script, 1))
          assert.deepStrictEqual(reset, { sha: "abc", force: true })
        }
      })
    })
  }
})
