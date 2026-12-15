/**
 * Two ExifTool driver errors with the same declared fields are equivalent, whatever defect each one carries.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { ExiftoolError } from "@beep/exiftool/ExiftoolError"

describe("Exiftool declared-field equivalence", () => {
  it("compares diagnostic fields and ignores the opaque defect cause", () => {
    const a = ExiftoolError.make({ message: "exiftool failed", operation: "readTags" })
    const b = ExiftoolError.make({ message: "exiftool failed", operation: "readTags" })
    const c = ExiftoolError.make({ message: "exiftool failed again", operation: "readTags" })
    const firstCause = ExiftoolError.fromUnknown("readTags", "exiftool failed", { cause: { reason: "first" } })
    const secondCause = ExiftoolError.fromUnknown("readTags", "exiftool failed", { cause: { reason: "second" } })

    assertTrue(ExiftoolError.equivalence(a, b))
    assertFalse(ExiftoolError.equivalence(a, c))
    assertTrue(ExiftoolError.equivalence(firstCause, secondCause))
  })
})
