/**
 * Two document text errors are equivalent when their declared fields are equal.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { DocTextError, DocTextErrorOptions } from "@beep/doc-text/DocTextError"

describe("DocText declared-field equivalence", () => {
  it("treats field-equal DocTextError instances as equivalent and field-different ones as distinct", () => {
    const a = DocTextError.fromReason("Extraction", DocTextErrorOptions.make({}))
    const b = DocTextError.fromReason("Extraction", DocTextErrorOptions.make({}))
    const c = DocTextError.fromReason("InputLimit", DocTextErrorOptions.make({}))

    assertTrue(DocTextError.equivalence(a, b))
    assertFalse(DocTextError.equivalence(a, c))
  })
})
