import { expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { Invariant } from "@inventory/kernel/Invariant"

import { boundDatabase, modelWorkerEnv } from "../src/Bindings.rules.ts"

it.effect.each([
  {},
  { DB: {} },
  { DB: { prepare: true, batch: () => [] } },
  { DB: { prepare: () => null, batch: true } }
])("rejects a missing or malformed DB binding %#", (env) =>
  boundDatabase(env).pipe(
    Effect.exit,
    Effect.map((exit) => {
      assertSuccess(
        Exit.findDefect(exit),
        Invariant.make({ message: "The model's Worker has no D1 database bound as DB." })
      )
    })
  )
)

it.effect("returns the supplied binding with callable operations", () => {
  const DB = { prepare: () => null, batch: () => [] }
  return boundDatabase({ DB }).pipe(Effect.map((binding) => expect(binding).toBe(DB)))
})

it("gives the Worker a notice key only when the stack gives one", () => {
  const bound = { database: "inventory", secret: "example", receiptKey: "example", secureCookies: true }
  expect(R.get(modelWorkerEnv({ ...bound, noticeKey: "example" }), "NOTICE_RESEND_KEY")).toEqual(O.some("example"))
  expect(R.has(modelWorkerEnv(bound), "NOTICE_RESEND_KEY")).toBe(false)
})

it("binds the knowledge model's GitHub settings only when the stack gives them", () => {
  const bound = { database: "inventory", secret: "example", receiptKey: "example", secureCookies: true }
  const given = modelWorkerEnv({ ...bound, knowledge: { token: "example", organization: "org_prairie" } })
  expect(R.filter(given, (_, key) => Str.startsWith("KNOWLEDGE_")(key))).toEqual({
    KNOWLEDGE_GITHUB_TOKEN: "example",
    KNOWLEDGE_GITHUB_ORGANIZATION: "org_prairie",
    KNOWLEDGE_GITHUB_OWNER: "beep-effect",
    KNOWLEDGE_GITHUB_REPO: "inventory-import"
  })
  expect(A.filter(R.keys(modelWorkerEnv(bound)), Str.startsWith("KNOWLEDGE_"))).toEqual([])
})
