import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"

import { BranchOutcome, GitBranch } from "@beep/github/GitBranch"
import type { GitHubError } from "@beep/github/GitHubError"
import type { GitHubGraphQlError } from "@beep/github/GraphQL"
import { Repo } from "@beep/github/Repo"

import { defectMessage } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"

const linked = { issueNodeId: "issue", repositoryNodeId: "repo", name: "main", sha: "sha" }

describe("GitBranch test doubles", () => {
  it.effect(
    "default methods identify the missing override when they run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const service = GitBranch.makeTest()
      const inRepo = Repo.provide(REPO)
      const create = yield* service.create("main", "sha").pipe(inRepo, defectMessage)
      assert.match(create, /GitBranch\.makeTest: create\(\) was called but not stubbed/)
      const upsert = yield* service.upsert("main", "sha").pipe(inRepo, defectMessage)
      assert.match(upsert, /GitBranch\.makeTest: upsert\(\) was called but not stubbed/)
      const exists = yield* service.exists("main").pipe(inRepo, defectMessage)
      assert.match(exists, /GitBranch\.makeTest: exists\(\) was called but not stubbed/)
      const sha = yield* service.sha("main").pipe(inRepo, defectMessage)
      assert.match(sha, /GitBranch\.makeTest: sha\(\) was called but not stubbed/)
      const shaOption = yield* service.shaOption("main").pipe(inRepo, defectMessage)
      assert.match(shaOption, /GitBranch\.makeTest: shaOption\(\) was called but not stubbed/)
      const reset = yield* service.reset("main", "sha").pipe(inRepo, defectMessage)
      assert.match(reset, /GitBranch\.makeTest: reset\(\) was called but not stubbed/)
      const remove = yield* service.remove("main").pipe(inRepo, defectMessage)
      assert.match(remove, /GitBranch\.makeTest: remove\(\) was called but not stubbed/)
      const createLinked = yield* service.createLinked(linked).pipe(inRepo, defectMessage)
      assert.match(createLinked, /GitBranch\.makeTest: createLinked\(\) was called but not stubbed/)
    })
  )

  it.layer(Layer.mergeAll(GitBranch.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "default layer exposes the same fail-loud double",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitBranch | Repo> {
        const service = yield* GitBranch
        const repo = yield* Repo
        const message = yield* service.sha("main").pipe(Repo.provide(repo), defectMessage)
        assert.match(message, /GitBranch\.makeTest: sha/)
      })
    )
  })

  it.layer(
    Layer.mergeAll(
      GitBranch.layerTest({
        create: dual(2, (_self: string, _sha: string) => Effect.void),
        upsert: dual(2, (_self: string, _sha: string) => Effect.succeed(BranchOutcome.Enum.Created)),
        exists: () => Effect.succeed(true),
        sha: () => Effect.succeed("sha"),
        shaOption: () => Effect.succeedSome("sha"),
        reset: dual(2, (_self: string, _sha: string) => Effect.void),
        remove: () => Effect.void,
        createLinked: () => Effect.void
      }),
      Repo.layer(REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "layer preserves all supplied overrides",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError | GitHubGraphQlError, GitBranch | Repo> {
        const service = yield* GitBranch
        const created = yield* service.create("main", "sha")
        assert.strictEqual(created, undefined)
        const upserted = yield* service.upsert("main", "sha")
        assert.strictEqual(upserted, BranchOutcome.Enum.Created)
        const exists = yield* service.exists("main")
        assert.isTrue(exists)
        const sha = yield* service.sha("main")
        assert.strictEqual(sha, "sha")
        const shaOption = yield* service.shaOption("main")
        assertSome(shaOption, "sha")
        const reset = yield* service.reset("main", "sha")
        assert.strictEqual(reset, undefined)
        const removed = yield* service.remove("main")
        assert.strictEqual(removed, undefined)
        const createdLinked = yield* service.createLinked(linked)
        assert.strictEqual(createdLinked, undefined)
      })
    )
  })
})
