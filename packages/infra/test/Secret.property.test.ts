import { describe, expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"

import { NonBlankSecret } from "../src/internal/secret.ts"

describe("secret presence without changing its bytes", () => {
  it("rejects blank text, including Unicode whitespace", () => {
    for (const text of ["", " ", "\t\r\n", "\u00a0\u2003\ufeff"]) {
      expect(NonBlankSecret.is(text)).toBe(false)
    }
  })

  it("keeps all surrounding whitespace on a supplied secret", () => {
    const text = " \t\u00a0key with spaces\ufeff\r\n"
    assertSuccess(NonBlankSecret.decodeResult(text), text)
  })

  it.prop("generates only nonblank secret text", [Arbitrary.schema(NonBlankSecret)], ([text]) => {
    expect(NonBlankSecret.is(text)).toBe(true)
  })
})
