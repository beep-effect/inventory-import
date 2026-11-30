import { expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"

import { Invariant } from "@inventory/kernel/Invariant"

import { boundDatabase } from "../src/Bindings.rules.ts"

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
