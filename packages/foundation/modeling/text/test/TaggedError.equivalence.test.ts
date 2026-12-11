import { describe, expect, it } from "@effect/vitest"
import * as S from "effect/Schema"

import { VerifiedTextAnchorError } from "@beep/text/VerifiedTextAnchor"

describe("@beep/text tagged-error declared equivalence", () => {
  it("compares verified text-anchor errors by declared fields", () => {
    const same = S.toEquivalence(VerifiedTextAnchorError)
    const first = VerifiedTextAnchorError.fromReason("QuoteMismatch")
    const second = VerifiedTextAnchorError.fromReason("QuoteMismatch")
    const different = VerifiedTextAnchorError.fromReason("StaleSource")

    expect(same(first, second)).toBe(true)
    expect(same(first, different)).toBe(false)
  })
})
