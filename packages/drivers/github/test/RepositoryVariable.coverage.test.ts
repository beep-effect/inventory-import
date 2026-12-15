import { assert, describe, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"
import type { RepositoryVariableShape } from "@beep/github/RepositoryVariable"
import { RepositoryVariable, VariableInfo } from "@beep/github/RepositoryVariable"

import { REPO, harness } from "./support/harness.ts"
import { unstubbedMessage } from "./support/services.ts"

/** How reading an unstubbed member's defect can fail: the member did not die, or its defect carried no message. */
type Unstubbed = Exit.Exit<void | ReadonlyArray<VariableInfo>, GitHubError> | S.SchemaError

const unstubbedMessages = Effect.fnUntraced(function* (
  stub: RepositoryVariableShape
): Effect.fn.Return<ReadonlyArray<string>, Unstubbed> {
  const set = yield* unstubbedMessage(stub.set("REGION", "west"))
  const list = yield* unstubbedMessage(stub.list)
  const remove = yield* unstubbedMessage(stub.remove("REGION"))
  const setForEnvironment = yield* unstubbedMessage(stub.setForEnvironment("prod", "REGION", "west"))
  const listForEnvironment = yield* unstubbedMessage(stub.listForEnvironment("prod"))
  const deleteForEnvironment = yield* unstubbedMessage(stub.deleteForEnvironment("prod", "REGION"))
  return [set, list, remove, setForEnvironment, listForEnvironment, deleteForEnvironment]
})

const UNSTUBBED = A.map(
  ["set", "list", "remove", "setForEnvironment", "listForEnvironment", "deleteForEnvironment"],
  (member) => `RepositoryVariable.makeTest: ${member}() was called but not stubbed — pass an override.`
)

describe("RepositoryVariable test-double behavior", () => {
  it.layer(Layer.mergeAll(RepositoryVariable.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "unstubbed members name the missing member, and die only when run",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, RepositoryVariable> {
        const direct = yield* unstubbedMessages(RepositoryVariable.makeTest())
        assert.deepStrictEqual(direct, UNSTUBBED)
        const defaults = yield* RepositoryVariable
        const layered = yield* unstubbedMessages(defaults)
        assert.deepStrictEqual(layered, UNSTUBBED)
      })
    )
  })

  const calls: Array<ReadonlyArray<string>> = []
  it.layer(
    Layer.mergeAll(
      RepositoryVariable.layerTest({
        set: dual(2, (name: string, value: string) =>
          Effect.sync(() => {
            calls.push(["set", name, value])
          })
        ),
        list: Effect.succeed([VariableInfo.make({ name: "REGION", value: "west" })]),
        remove: (name) =>
          Effect.sync(() => {
            calls.push(["remove", name])
          }),
        setForEnvironment: dual(3, (environment: string, name: string, value: string) =>
          Effect.sync(() => {
            calls.push(["setForEnvironment", environment, name, value])
          })
        ),
        listForEnvironment: (environment) =>
          Effect.sync(() => {
            calls.push(["listForEnvironment", environment])
            return [VariableInfo.make({ name: "REGION", value: "west" })]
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
      "the layer honors every override and forwards its arguments",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, RepositoryVariable | Repo> {
        const start = A.length(calls)
        const service = yield* RepositoryVariable
        const set = yield* service.set("REGION", "west")
        assert.isUndefined(set)
        const list = yield* service.list
        assert.deepStrictEqual(list, [VariableInfo.make({ name: "REGION", value: "west" })])
        const remove = yield* service.remove("REGION")
        assert.isUndefined(remove)
        const setForEnvironment = yield* service.setForEnvironment("prod", "REGION", "west")
        assert.isUndefined(setForEnvironment)
        const listForEnvironment = yield* service.listForEnvironment("prod")
        assert.deepStrictEqual(listForEnvironment, [VariableInfo.make({ name: "REGION", value: "west" })])
        const deleteForEnvironment = yield* service.deleteForEnvironment("prod", "REGION")
        assert.isUndefined(deleteForEnvironment)
        assert.deepStrictEqual(A.drop(calls, start), [
          ["set", "REGION", "west"],
          ["remove", "REGION"],
          ["setForEnvironment", "prod", "REGION", "west"],
          ["listForEnvironment", "prod"],
          ["deleteForEnvironment", "prod", "REGION"]
        ])
      })
    )
  })
})

/** One write of the authorization tests: its label, the write, and the path of the read that refuses it. */
interface RefusedWrite {
  readonly label: string
  readonly write: (variables: RepositoryVariableShape) => ReturnType<RepositoryVariableShape["remove"]>
  readonly path: string
}

const REFUSED_WRITES: ReadonlyArray<RefusedWrite> = [
  {
    label: "repository",
    write: (variables) => variables.set("REGION", "west"),
    path: "/repos/acme/widget/actions/variables/REGION"
  },
  {
    label: "environment",
    write: (variables) => variables.setForEnvironment("prod", "REGION", "west"),
    path: "/repos/acme/widget/environments/prod/variables/REGION"
  }
]

for (const refused of REFUSED_WRITES) {
  describe(`RepositoryVariable ${refused.label} authorization failure`, () => {
    const { script, base } = harness([{ status: 403, body: { message: "Forbidden" } }])
    it.layer(RepositoryVariable.layer.pipe(Layer.provideMerge(base)), { timeout: "30 seconds" })((it) => {
      it.effect(
        "propagates a failed existence read and sends no write",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, RepositoryVariable | Repo> {
          const service = yield* RepositoryVariable
          const error = yield* Effect.flip(refused.write(service))
          assertTrue(GitHubError.is(error))
          assert.strictEqual(error.kind, "Unauthorized")
          assert.strictEqual(script.count(), 1)
          const last = A.last(script.calls).pipe(O.map((call) => [call.method, call.path]))
          assertSome(last, ["GET", refused.path])
        })
      )
    })
  })
}
