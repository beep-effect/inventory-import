import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"

import { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

describe("CatalogAssemblyError property floor", () => {
  roundTrips("CatalogAssemblyError", CatalogAssemblyError)

  it.effect.prop(
    "source projection preserves path and cause and retains reasons only for hooks",
    [Arbitrary.schema(CatalogAssemblyError)],
    ([error]) =>
      Effect.sync(() => {
        const failure = error.failure
        assert.strictEqual(failure.source, error.source)
        assert.strictEqual(failure.path, error.path)
        assert.strictEqual(failure.cause, error.cause)
        if (failure.source === "Hooks") assert.strictEqual(failure.reason, error.reason)
        else assert.notProperty(failure, "reason")
      }),
    defaultRuns
  )
})
