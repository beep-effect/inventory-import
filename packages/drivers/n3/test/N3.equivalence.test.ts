import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { N3TurtleCodecError } from "@beep/n3/N3Error"

describe("N3 declared-field equivalence", () => {
  it("treats field-equal errors as equivalent and field-different errors as distinct", () => {
    const a = N3TurtleCodecError.make({ message: "N3 rejected the source", reason: "ParseFailed" })
    const b = N3TurtleCodecError.make({ message: "N3 rejected the source", reason: "ParseFailed" })
    const c = N3TurtleCodecError.make({ message: "N3 rejected the source", reason: "SerializeFailed" })

    assertTrue(N3TurtleCodecError.equivalence(a, b))
    assertFalse(N3TurtleCodecError.equivalence(a, c))
  })
})
