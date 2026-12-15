import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"

import { DeploymentEnvironment, DeploymentEnvironmentInfo } from "@beep/github/DeploymentEnvironment"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"

import { REPO } from "./support/harness.ts"
import { unstubbedMessage } from "./support/services.ts"

describe("DeploymentEnvironment test doubles", () => {
  it.effect(
    "default members identify the missing override when they run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const service = DeploymentEnvironment.makeTest()
      const upsert = yield* unstubbedMessage(service.upsert("prod", {}))
      assert.strictEqual(
        upsert,
        "DeploymentEnvironment.makeTest: upsert() was called but not stubbed — pass an override."
      )
      const remove = yield* unstubbedMessage(service.remove("prod"))
      assert.strictEqual(
        remove,
        "DeploymentEnvironment.makeTest: remove() was called but not stubbed — pass an override."
      )
      const list = yield* unstubbedMessage(service.list)
      assert.strictEqual(list, "DeploymentEnvironment.makeTest: list() was called but not stubbed — pass an override.")
    })
  )

  it.layer(DeploymentEnvironment.layerTest(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "default layer exposes the same fail-loud double",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DeploymentEnvironment> {
        const service = yield* DeploymentEnvironment
        const upsert = yield* unstubbedMessage(service.upsert("prod", {}))
        assert.match(upsert, /DeploymentEnvironment\.makeTest: upsert/)
      })
    )
  })

  it.layer(
    Layer.mergeAll(
      DeploymentEnvironment.layerTest({
        upsert: dual(2, (_name: string, _config: Record<string, unknown>) => Effect.void),
        list: Effect.succeed([DeploymentEnvironmentInfo.make({ name: "prod" })]),
        remove: () => Effect.void
      }),
      Repo.layer(REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "layer preserves all supplied overrides",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, DeploymentEnvironment | Repo> {
        const service = yield* DeploymentEnvironment
        const upsert = yield* service.upsert("prod", {})
        assert.isUndefined(upsert)
        const list = yield* service.list
        assert.deepStrictEqual(list, [DeploymentEnvironmentInfo.make({ name: "prod" })])
        const remove = yield* service.remove("prod")
        assert.isUndefined(remove)
      })
    )
  })
})
