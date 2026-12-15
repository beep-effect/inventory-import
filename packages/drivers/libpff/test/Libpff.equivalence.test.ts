/**
 * Two libpff errors with the same fields are equivalent under the schema's own equivalence.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { LibpffError, LibpffErrorOptions } from "@beep/libpff/LibpffError"

describe("Libpff declared-field equivalence", () => {
  it("treats field-equal LibpffError instances as equivalent and field-different ones as distinct", () => {
    const noContext = LibpffErrorOptions.make({})
    const a = LibpffError.fromReason("Process", noContext)
    const b = LibpffError.fromReason("Process", noContext)
    const c = LibpffError.fromReason("Timeout", noContext)

    assertTrue(LibpffError.equivalence(a, b))
    assertFalse(LibpffError.equivalence(a, c))
  })
})
