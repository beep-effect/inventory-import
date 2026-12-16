import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { ShaclEngineError } from "@beep/shacl/Shacl"

describe("SHACL declared-field equivalence", () => {
  it("treats field-equal errors as equivalent and field-different errors as distinct", () => {
    const a = ShaclEngineError.make({ message: "validation failed", reason: "ValidationFailed" })
    const b = ShaclEngineError.make({ message: "validation failed", reason: "ValidationFailed" })
    const c = ShaclEngineError.make({ message: "validation failed", reason: "DatasetLoadFailed" })

    assertTrue(ShaclEngineError.equivalence(a, b))
    assertFalse(ShaclEngineError.equivalence(a, c))
  })
})
