import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { RawTomlError } from "../../src/internal/diagnostics.ts"
import { GuardExceeded, assertCap } from "../../src/internal/limits.ts"

it.effect("caps accept positive safe integers in either call form and reject invalid bounds", () =>
  Effect.sync(() => {
    assert.strictEqual(assertCap("depth", 1), 1)
    assert.strictEqual(assertCap(256)("depth"), 256)
    for (const value of [0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(() => assertCap("depth", value), /@beep\/toml internal cap depth must be a positive integer/)
    }
  })
)

it.effect("guard and raw error signals use their class names", () =>
  Effect.sync(() => {
    assert.strictEqual(GuardExceeded.new("NestingDepthExceeded", 256, 257, 12).name, "@beep/toml/GuardExceeded")
    assert.strictEqual(
      RawTomlError.make({ code: "ExpectedKey", message: "Expected a key", offset: 0, length: 1 }).name,
      "@beep/toml/RawTomlError"
    )
  })
)
