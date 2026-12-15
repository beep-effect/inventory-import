import { assert, describe, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"
import { Ruleset, RulesetInfo } from "@beep/github/Ruleset"

import type { ScriptedFetch } from "./support/fixtures.ts"
import { defectMessage } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { resourceCase } from "./support/services.ts"

const PAYLOAD = { name: "main", target: "branch", enforcement: "active" }
const mainRuleset = RulesetInfo.make({ id: 7, name: "main", source_type: "Repository" })

describe("Ruleset test-double behavior", () => {
  it.effect(
    "unstubbed operations name the missing member when they run, the list included",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const service = Ruleset.makeTest()
      const inRepo = Repo.provide(REPO)
      const upsert = yield* service.upsert(PAYLOAD).pipe(inRepo, defectMessage)
      assert.strictEqual(upsert, "Ruleset.makeTest: upsert() was called but not stubbed — pass an override.")
      const remove = yield* service.remove(7).pipe(inRepo, defectMessage)
      assert.strictEqual(remove, "Ruleset.makeTest: remove() was called but not stubbed — pass an override.")
      const teamId = yield* service.teamId("ops").pipe(inRepo, defectMessage)
      assert.strictEqual(teamId, "Ruleset.makeTest: teamId() was called but not stubbed — pass an override.")
      const roleId = yield* service.roleId("admin").pipe(inRepo, defectMessage)
      assert.strictEqual(roleId, "Ruleset.makeTest: roleId() was called but not stubbed — pass an override.")
      const list = yield* service.list.pipe(inRepo, defectMessage)
      assert.strictEqual(list, "Ruleset.makeTest: list() was called but not stubbed — pass an override.")
    })
  )

  it.layer(Layer.mergeAll(Ruleset.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "the default test layer is the same fail-loud double",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Ruleset | Repo> {
        const defaults = yield* Ruleset
        const repo = yield* Repo
        const message = yield* defaults.upsert(PAYLOAD).pipe(Repo.provide(repo), defectMessage)
        assert.match(message, /Ruleset\.makeTest: upsert\(\)/)
      })
    )
  })

  const calls: Array<ReadonlyArray<string | number>> = []
  it.layer(
    Layer.mergeAll(
      Ruleset.layerTest({
        upsert: (payload) =>
          Effect.sync(() => {
            calls.push(["upsert", payload.name, payload.target, payload.enforcement])
          }),
        list: Effect.succeed([mainRuleset]),
        remove: (id) =>
          Effect.sync(() => {
            calls.push(["remove", id])
          }),
        teamId: (slug) =>
          Effect.sync(() => {
            calls.push(["teamId", slug])
            return 42
          }),
        roleId: (name) =>
          Effect.sync(() => {
            calls.push(["roleId", name])
            return 7
          })
      }),
      Repo.layer(REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "the layer honors every override and forwards its arguments",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
        const start = A.length(calls)
        const service = yield* Ruleset
        const upserted = yield* service.upsert(PAYLOAD)
        assert.strictEqual(upserted, undefined)
        const listed = yield* service.list
        assert.deepStrictEqual(listed, [mainRuleset])
        const removed = yield* service.remove(7)
        assert.strictEqual(removed, undefined)
        const team = yield* service.teamId("ops")
        assert.strictEqual(team, 42)
        const role = yield* service.roleId("admin")
        assert.strictEqual(role, 7)
        assert.deepStrictEqual(A.drop(calls, start), [
          ["upsert", "main", "branch", "active"],
          ["remove", 7],
          ["teamId", "ops"],
          ["roleId", "admin"]
        ])
      })
    )
  })
})

describe("Ruleset malformed role response", () => {
  resourceCase({
    name: "rejects a matching role whose id is malformed instead of returning it",
    layer: Ruleset.layer,
    replies: [{ status: 200, body: { roles: [{ name: "admin", id: "not-a-number" }] } }],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, never, Ruleset | Repo> {
      const service = yield* Ruleset
      const result = yield* Effect.result(service.roleId("admin"))
      assertFailure(result, GitHubError.decode("Ruleset.roleId", { reason: "organization role id was not a number" }))
      const last = A.last(script.calls)
      assert.deepStrictEqual(
        O.map(last, (call) => [call.method, call.path]),
        O.some(["GET", "/orgs/acme/organization-roles"])
      )
    })
  })
})
