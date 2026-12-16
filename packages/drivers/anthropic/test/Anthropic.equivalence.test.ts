/**
 * Two repair failures with the same fields are the same failure; a different message makes them two.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { RepairError } from "@beep/anthropic/AnthropicError"

describe("Anthropic declared-field equivalence", () => {
  it("treats field-equal repair errors as equivalent and field-different ones as distinct", () => {
    const a = RepairError.make({ message: "repair call failed", operation: "generate_tool_json" })
    const b = RepairError.make({ message: "repair call failed", operation: "generate_tool_json" })
    const c = RepairError.make({ message: "repair call failed again", operation: "generate_tool_json" })

    assertTrue(RepairError.equivalence(a, b))
    assertFalse(RepairError.equivalence(a, c))
  })
})
