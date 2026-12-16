import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure, assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Result from "effect/Result"

import { InvalidSpdxExpressionError, License } from "@beep/spdx/License"
import { LicenseException } from "@beep/spdx/LicenseException"

import { typedFailurePreservingTraceAnnotations } from "./support/typedFailure.ts"

describe("LicenseException", () => {
  it.effect(
    "makes a known exception id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidSpdxExpressionError> {
      const e = yield* LicenseException.parse("Classpath-exception-2.0")
      assert.strictEqual(e.id, "Classpath-exception-2.0")
      assert.isFalse(e.deprecated)
    })
  )
  it.effect(
    "fails typed on an unknown exception",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LicenseException> {
      const exit = yield* Effect.exit(LicenseException.parse("Not-An-Exception"))
      const cause = exit.pipe(Exit.filterCause, Result.getOrThrow)
      assertExitFailure(
        exit,
        typedFailurePreservingTraceAnnotations(cause, InvalidSpdxExpressionError.make({ input: "Not-An-Exception" }))
      )
      const error = yield* Effect.flip(LicenseException.parse("Not-An-Exception"))
      assert.instanceOf(error, InvalidSpdxExpressionError, "the failure is the shared typed error, never a defect")
      assert.strictEqual(error.input, "Not-An-Exception")
    })
  )
  it.effect(
    "rejects a LicenseRef-shaped id (exceptions require catalog membership)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* Effect.exit(LicenseException.parse("LicenseRef-Foo"))
      const cause = exit.pipe(Exit.filterCause, Result.getOrThrow)
      assertExitFailure(
        exit,
        typedFailurePreservingTraceAnnotations(cause, InvalidSpdxExpressionError.make({ input: "LicenseRef-Foo" }))
      )
    })
  )
  it("predicate reads the catalog", () => {
    assert.isTrue(LicenseException.isKnownId("Bison-exception-2.2"))
    assert.isFalse(LicenseException.isKnownId("Not-An-Exception"))
    assert.isFalse(LicenseException.isDeprecatedId("Classpath-exception-2.0"))
  })
  it("parseResult is the sync primitive", () => {
    assertSuccess(
      LicenseException.parseResult("Classpath-exception-2.0"),
      LicenseException.of("Classpath-exception-2.0")
    )
    assertFailure(
      LicenseException.parseResult("Not-An-Exception"),
      InvalidSpdxExpressionError.make({ input: "Not-An-Exception" })
    )
  })
  it("of constructs from typed parts", () => {
    const e = LicenseException.of("Classpath-exception-2.0")
    assert.strictEqual(e.id, "Classpath-exception-2.0")
    assert.isFalse(e.deprecated)
    const dep = LicenseException.of("Nokia-Qt-exception-1.1", true)
    assert.strictEqual(dep.id, "Nokia-Qt-exception-1.1")
    assert.isTrue(dep.deprecated)
  })
  it("reuses the shared error from License, not a parallel type", () => {
    const licErr = License.parseResult("NOT-A-LICENSE")
    const excErr = LicenseException.parseResult("Not-An-Exception")
    assertFailure(licErr, InvalidSpdxExpressionError.make({ input: "NOT-A-LICENSE" }))
    assertFailure(excErr, InvalidSpdxExpressionError.make({ input: "Not-An-Exception" }))
    assert.instanceOf(licErr.failure, InvalidSpdxExpressionError)
    assert.instanceOf(excErr.failure, InvalidSpdxExpressionError)
  })
})
