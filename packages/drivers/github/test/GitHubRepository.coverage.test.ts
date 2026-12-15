import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"

import type { GitHubError } from "@beep/github/GitHubError"
import type { GitHubRepositoryShape, RepositorySettings } from "@beep/github/GitHubRepository"
import { AppliedSettings, GitHubRepository } from "@beep/github/GitHubRepository"
import { Repo } from "@beep/github/Repo"

import { repositoryFixture } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { unstubbedMessage } from "./support/services.ts"

it.layer(Layer.merge(GitHubRepository.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
  it.effect(
    "unstubbed repository members identify the missing override",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubRepository> {
      const repository = yield* GitHubRepository
      const direct = GitHubRepository.makeTest()
      const reads: ReadonlyArray<readonly [string, Effect.Effect<RepositorySettings | string, GitHubError, Repo>]> = [
        ["settings", repository.settings],
        ["defaultBranch", direct.defaultBranch],
        ["nodeId", direct.nodeId],
        ["ownerType", direct.ownerType]
      ]
      for (const [member, effect] of reads) {
        const message = yield* unstubbedMessage(effect)
        assert.strictEqual(message, `GitHubRepository.makeTest: ${member} was read but not stubbed — pass an override.`)
      }
      const updateSettings = yield* unstubbedMessage(direct.updateSettings({}))
      assert.match(updateSettings, /updateSettings was read but not stubbed/)
      const applySettings = yield* unstubbedMessage(direct.applySettings({}))
      assert.match(applySettings, /applySettings was read but not stubbed/)
    })
  )
})

const payload = repositoryFixture({ default_branch: "next", node_id: "node" })
const overrides: GitHubRepositoryShape = {
  settings: Effect.succeed(payload),
  updateSettings: () => Effect.succeed(payload),
  defaultBranch: Effect.succeed("next"),
  nodeId: Effect.succeed("node"),
  ownerType: Effect.succeed("Organization"),
  applySettings: (settings) => Effect.succeed(AppliedSettings.make({ rest: R.keys(settings), graphql: [] }))
}

it.layer(Layer.merge(GitHubRepository.layerTest(overrides), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
  it.effect(
    "repository doubles preserve every explicit override",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubRepository | Repo> {
      const direct = GitHubRepository.makeTest(overrides)
      const repository = yield* GitHubRepository
      assert.strictEqual(repository.settings, overrides.settings)
      assert.strictEqual(direct.updateSettings, overrides.updateSettings)
      const settings = yield* repository.settings
      assert.deepStrictEqual(settings, payload)
      const updated = yield* direct.updateSettings({ has_wiki: true })
      assert.deepStrictEqual(updated, payload)
      const defaultBranch = yield* repository.defaultBranch
      assert.strictEqual(defaultBranch, "next")
      const nodeId = yield* repository.nodeId
      assert.strictEqual(nodeId, "node")
      const ownerType = yield* repository.ownerType
      assert.strictEqual(ownerType, "Organization")
      const applied = yield* repository.applySettings({ has_wiki: false })
      assert.deepStrictEqual(applied, AppliedSettings.make({ rest: ["has_wiki"], graphql: [] }))
    })
  )
})
