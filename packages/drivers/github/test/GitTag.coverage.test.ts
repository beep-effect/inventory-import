import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { GitHubError } from "@beep/github/GitHubError"
import type { GitTagShape } from "@beep/github/GitTag"
import { GitTag, TagRef } from "@beep/github/GitTag"
import { Repo } from "@beep/github/Repo"

import { REPO } from "./support/harness.ts"
import { resourceCase, unstubbedMessage } from "./support/services.ts"

const overrides: GitTagShape = {
  create: dual(2, (_tag: string, _sha: string) => Effect.void),
  upsert: dual(2, (_tag: string, _sha: string) => Effect.void),
  remove: () => Effect.void,
  list: () => Effect.succeed([TagRef.make({ tag: "v1", sha: "sha" })]),
  resolve: () => Effect.succeed("sha"),
  latestSemver: () => Effect.succeedNone
}

describe("GitTag doubles", () => {
  it.layer(GitTag.layerTest(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "unstubbed tag doubles name every member",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitTag> {
        const tags = yield* GitTag
        const direct = GitTag.makeTest()
        const create = yield* unstubbedMessage(tags.create("v1", "sha"))
        assert.match(create, /create\(\) was called but not stubbed/)
        const upsert = yield* unstubbedMessage(direct.upsert("v1", "sha"))
        assert.match(upsert, /upsert\(\) was called but not stubbed/)
        const remove = yield* unstubbedMessage(direct.remove("v1"))
        assert.match(remove, /remove\(\) was called but not stubbed/)
        const list = yield* unstubbedMessage(direct.list())
        assert.match(list, /list\(\) was called but not stubbed/)
        const resolve = yield* unstubbedMessage(direct.resolve("v1"))
        assert.match(resolve, /resolve\(\) was called but not stubbed/)
        const latestSemver = yield* unstubbedMessage(direct.latestSemver())
        assert.match(latestSemver, /latestSemver\(\) was called but not stubbed/)
      })
    )
  })

  it.layer(Layer.merge(GitTag.layerTest(overrides), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "tag doubles retain all configured operations",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
        const direct = GitTag.makeTest(overrides)
        const tags = yield* GitTag
        assert.strictEqual(direct.create, overrides.create)
        yield* tags.create("v1", "sha")
        yield* tags.upsert("v1", "sha")
        yield* tags.remove("v1")
        const listed = yield* tags.list()
        assert.deepStrictEqual(listed, [TagRef.make({ tag: "v1", sha: "sha" })])
        const resolved = yield* tags.resolve("v1")
        assert.strictEqual(resolved, "sha")
        const latest = yield* tags.latestSemver()
        assertNone(latest)
      })
    )
  })
})

describe("GitTag over scripted HTTP", () => {
  resourceCase({
    name: "empty names fail each operation before transport",
    layer: GitTag.layer,
    replies: [],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, unknown, GitTag | Repo> {
      const tags = yield* GitTag
      for (const operation of [
        tags.create("refs/tags/ ", "sha"),
        tags.upsert("tags/ ", "sha"),
        tags.remove(""),
        tags.resolve(" ")
      ]) {
        const error = yield* Effect.flip(operation)
        assert.strictEqual(error.kind, "Rejected")
        assert.strictEqual(error.reason, "a tag name is required")
      }
      assert.strictEqual(script.count(), 0)
    })
  })

  resourceCase({
    name: "list without options preserves all names and commits",
    layer: GitTag.layer,
    replies: [
      {
        status: 200,
        body: [
          { name: "v1.0.0", commit: { sha: "one" } },
          { name: "nightly", commit: { sha: "two" } }
        ]
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tags = yield* GitTag
      const listed = yield* tags.list()
      assert.deepStrictEqual(listed, [
        TagRef.make({ tag: "v1.0.0", sha: "one" }),
        TagRef.make({ tag: "nightly", sha: "two" })
      ])
    })
  })

  resourceCase({
    name: "resolve rejects a non-commit target",
    layer: GitTag.layer,
    replies: [{ status: 200, body: { object: { sha: "tree", type: "tree" } } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, string, GitTag | Repo> {
      const tags = yield* GitTag
      const error = yield* Effect.flip(tags.resolve("v1"))
      assert.strictEqual(error.kind, "Rejected")
      assert.strictEqual(error.reason, "tag v1 points at a tree, not a commit")
    })
  })

  resourceCase({
    name: "latestSemver skips excluded prefixes and absent extracted versions",
    layer: GitTag.layer,
    replies: [
      {
        status: 200,
        body: A.map(["other@v9.0.0", "pkg@v", "pkg@v1.0.0"], (name) => ({ name, commit: { sha: name } }))
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tags = yield* GitTag
      const latest = yield* tags.latestSemver({ prefix: "pkg@" })
      assertSome(
        O.map(latest, (tag) => tag.tag),
        "pkg@v1.0.0"
      )
    })
  })
})
