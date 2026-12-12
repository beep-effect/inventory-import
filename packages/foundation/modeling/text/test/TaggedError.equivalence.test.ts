import { describe, expect, it } from "@effect/vitest"

import { VerifiedTextAnchorError } from "@beep/text/VerifiedTextAnchor"

describe("@beep/text tagged-error declared equivalence", () => {
  it("compares verified text-anchor errors by declared fields", () => {
    const first = VerifiedTextAnchorError.fromReason("QuoteMismatch")
    const second = VerifiedTextAnchorError.fromReason("QuoteMismatch")
    const different = VerifiedTextAnchorError.fromReason("StaleSource")

    expect(VerifiedTextAnchorError.equivalence(first, second)).toBe(true)
    expect(VerifiedTextAnchorError.equivalence(first, different)).toBe(false)
  })
})
