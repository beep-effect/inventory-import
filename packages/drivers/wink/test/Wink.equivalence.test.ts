import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { WinkEngineError } from "@beep/wink/WinkError"

describe("Wink declared-field equivalence", () => {
  it("compares diagnostic identity while excluding the opaque defect cause", () => {
    const a = WinkEngineError.make({ cause: "first", message: "runtime failed", operation: "initialize" })
    const b = WinkEngineError.make({ cause: "first", message: "runtime failed", operation: "initialize" })
    const c = WinkEngineError.make({ cause: "first", message: "runtime failed", operation: "read" })
    const differentCause = WinkEngineError.make({
      cause: "second",
      message: "runtime failed",
      operation: "initialize"
    })

    assertTrue(WinkEngineError.equivalence(a, b))
    assertFalse(WinkEngineError.equivalence(a, c))
    assertTrue(WinkEngineError.equivalence(a, differentCause))
  })
})
