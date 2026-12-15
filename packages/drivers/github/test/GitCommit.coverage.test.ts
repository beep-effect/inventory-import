import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { GitCommitShape } from "@beep/github/GitCommit"
import { CommitRef, GitCommit } from "@beep/github/GitCommit"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo, RepoRef } from "@beep/github/Repo"

import { defectMessage } from "./support/fixtures.ts"
import { assertFailsWith, resourceCase } from "./support/services.ts"

const STUB_REPO = RepoRef.make({ owner: "o", repo: "r" })
const repoLayer = Repo.layer(STUB_REPO)

const ref = CommitRef.make({ sha: "commit", treeSha: "tree", parents: [] })
const overrides: Partial<GitCommitShape> = {
  get: () => Effect.succeed(ref),
  createTree: () => Effect.succeed("tree"),
  createCommit: () => Effect.succeed("commit"),
  commitFiles: () => Effect.succeed("commit")
}

describe("GitCommit test double contract", () => {
  it.effect(
    "names every unstubbed operation when it runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const double = GitCommit.makeTest()
      const get = yield* double.get("sha").pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(get, /GitCommit.makeTest: get\(\)/)
      const createTree = yield* double.createTree({ changes: [] }).pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(createTree, /GitCommit.makeTest: createTree\(\)/)
      const createCommit = yield* double
        .createCommit({ message: "m", tree: "t", parents: [] })
        .pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(createCommit, /GitCommit.makeTest: createCommit\(\)/)
      const commitFiles = yield* double
        .commitFiles({ branch: "main", message: "m", changes: [] })
        .pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(commitFiles, /GitCommit.makeTest: commitFiles\(\)/)
    })
  )

  it.layer(repoLayer, { timeout: "30 seconds" })("repository context", (it) => {
    it.effect(
      "preserves all supplied operations",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Repo> {
        const double = GitCommit.makeTest(overrides)
        const got = yield* double.get("sha")
        assert.strictEqual(got, ref)
        const createdTree = yield* double.createTree({ changes: [] })
        assert.strictEqual(createdTree, "tree")
        const createdCommit = yield* double.createCommit({ message: "m", tree: "t", parents: [] })
        assert.strictEqual(createdCommit, "commit")
        const committed = yield* double.commitFiles({ branch: "main", message: "m", changes: [] })
        assert.strictEqual(committed, "commit")
      })
    )
  })

  it.layer(GitCommit.layerTest(), { timeout: "30 seconds" })("default layer", (it) => {
    it.effect(
      "provides the same unstubbed contract",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitCommit> {
        const double = yield* GitCommit
        const get = yield* double.get("sha").pipe(Repo.provide(STUB_REPO), defectMessage)
        assert.match(get, /not stubbed/)
      })
    )
  })

  it.layer(Layer.merge(GitCommit.layerTest(overrides), repoLayer), { timeout: "30 seconds" })(
    "configured layer",
    (it) => {
      it.effect(
        "provides the supplied operation",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitCommit | Repo> {
          const double = yield* GitCommit
          const got = yield* double.get("sha")
          assert.strictEqual(got, ref)
        })
      )
    }
  )
})

for (const [name, invalid] of [
  ["parent sha", { sha: "commit", tree: { sha: "tree" }, parents: [{ sha: null }] }],
  ["null parent", { sha: "commit", tree: { sha: "tree" }, parents: [null] }],
  ["missing tree", { sha: "commit", parents: [] }],
  ["null tree", { sha: "commit", tree: null, parents: [] }],
  ["missing parents", { sha: "commit", tree: { sha: "tree" } }]
] as const) {
  resourceCase({
    name: `returns a typed Git Database commit decode failure for invalid ${name}`,
    layer: GitCommit.layer,
    replies: [{ status: 200, body: invalid }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitCommit | Repo> {
      const service = yield* GitCommit
      yield* assertFailsWith({ effect: service.get("commit"), kind: "Decode", operation: "GitCommit.get" })
    })
  })
}
