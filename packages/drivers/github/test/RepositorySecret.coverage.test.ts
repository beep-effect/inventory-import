import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import * as Base64 from "effect/encoding/Base64"

import type { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"
import type { RepositorySecretShape, SecretScope } from "@beep/github/RepositorySecret"
import { RepositorySecret, SecretInfo } from "@beep/github/RepositorySecret"

import { REPO, harness } from "./support/harness.ts"
import { unstubbedMessage } from "./support/services.ts"

const value = Redacted.make("secret-value")

/** How reading an unstubbed member's defect can fail: the member did not die, or its defect carried no message. */
type Unstubbed = Exit.Exit<void | ReadonlyArray<SecretInfo>, GitHubError> | S.SchemaError

const unstubbedMessages = Effect.fnUntraced(function* (
  stub: RepositorySecretShape
): Effect.fn.Return<ReadonlyArray<string>, Unstubbed> {
  const set = yield* unstubbedMessage(stub.set("TOKEN", value, "actions"))
  const list = yield* unstubbedMessage(stub.list("actions"))
  const remove = yield* unstubbedMessage(stub.remove("TOKEN", "actions"))
  const setForEnvironment = yield* unstubbedMessage(stub.setForEnvironment("prod", "TOKEN", value))
  const listForEnvironment = yield* unstubbedMessage(stub.listForEnvironment("prod"))
  const deleteForEnvironment = yield* unstubbedMessage(stub.deleteForEnvironment("prod", "TOKEN"))
  return [set, list, remove, setForEnvironment, listForEnvironment, deleteForEnvironment]
})

const UNSTUBBED = A.map(
  ["set", "list", "remove", "setForEnvironment", "listForEnvironment", "deleteForEnvironment"],
  (member) => `RepositorySecret.makeTest: ${member}() was called but not stubbed — pass an override.`
)

describe("RepositorySecret test doubles", () => {
  it.layer(Layer.mergeAll(RepositorySecret.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "every unstubbed member identifies the missing override when it runs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, RepositorySecret> {
        const layered = yield* RepositorySecret
        const fromLayer = yield* unstubbedMessages(layered)
        assert.deepStrictEqual(fromLayer, UNSTUBBED)
        const direct = yield* unstubbedMessages(RepositorySecret.makeTest())
        assert.deepStrictEqual(direct, UNSTUBBED)
      })
    )
  })

  const calls: Array<ReadonlyArray<unknown>> = []
  it.layer(
    Layer.mergeAll(
      RepositorySecret.layerTest({
        set: dual(3, (name: string, secret: Redacted.Redacted<string>, scope: SecretScope) =>
          Effect.sync(() => {
            calls.push(["set", name, secret, scope])
          })
        ),
        list: (scope) =>
          Effect.sync(() => {
            calls.push(["list", scope])
            return [SecretInfo.make({ name: "TOKEN" })]
          }),
        remove: dual(2, (name: string, scope: SecretScope) =>
          Effect.sync(() => {
            calls.push(["remove", name, scope])
          })
        ),
        setForEnvironment: dual(3, (environment: string, name: string, secret: Redacted.Redacted<string>) =>
          Effect.sync(() => {
            calls.push(["setForEnvironment", environment, name, secret])
          })
        ),
        listForEnvironment: (environment) =>
          Effect.sync(() => {
            calls.push(["listForEnvironment", environment])
            return [SecretInfo.make({ name: "ENV_TOKEN" })]
          }),
        deleteForEnvironment: dual(2, (environment: string, name: string) =>
          Effect.sync(() => {
            calls.push(["deleteForEnvironment", environment, name])
          })
        )
      }),
      Repo.layer(REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "all overrides receive the original arguments and return their results",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, RepositorySecret | Repo> {
        const service = yield* RepositorySecret
        const start = A.length(calls)
        const set = yield* service.set("TOKEN", value, "dependabot")
        assert.isUndefined(set)
        const list = yield* service.list("codespaces")
        assert.deepStrictEqual(list, [SecretInfo.make({ name: "TOKEN" })])
        const remove = yield* service.remove("TOKEN", "actions")
        assert.isUndefined(remove)
        const setForEnvironment = yield* service.setForEnvironment("prod", "TOKEN", value)
        assert.isUndefined(setForEnvironment)
        const listForEnvironment = yield* service.listForEnvironment("prod")
        assert.deepStrictEqual(listForEnvironment, [SecretInfo.make({ name: "ENV_TOKEN" })])
        const deleteForEnvironment = yield* service.deleteForEnvironment("prod", "TOKEN")
        assert.isUndefined(deleteForEnvironment)
        assert.deepStrictEqual(A.drop(calls, start), [
          ["set", "TOKEN", value, "dependabot"],
          ["list", "codespaces"],
          ["remove", "TOKEN", "actions"],
          ["setForEnvironment", "prod", "TOKEN", value],
          ["listForEnvironment", "prod"],
          ["deleteForEnvironment", "prod", "TOKEN"]
        ])
      })
    )
  })
})

describe("RepositorySecret Actions writes through the live client", () => {
  const { script, base } = harness([
    { status: 200, body: { key: Base64.encode(new Uint8Array(32).fill(7)), key_id: "key-123" } },
    { status: 204 },
    { status: 204 }
  ])
  it.layer(RepositorySecret.layer.pipe(Layer.provideMerge(base)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "set and remove in the Actions store keep the repository coordinate",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, RepositorySecret | Repo> {
        const service = yield* RepositorySecret
        const set = yield* service.set("TOKEN", value, "actions")
        assert.isUndefined(set)
        const remove = yield* service.remove("TOKEN", "actions")
        assert.isUndefined(remove)
        assert.deepStrictEqual(
          A.map(script.calls, (call) => [call.method, call.path]),
          [
            ["GET", "/repos/acme/widget/actions/secrets/public-key"],
            ["PUT", "/repos/acme/widget/actions/secrets/TOKEN"],
            ["DELETE", "/repos/acme/widget/actions/secrets/TOKEN"]
          ]
        )
      })
    )
  })
})
