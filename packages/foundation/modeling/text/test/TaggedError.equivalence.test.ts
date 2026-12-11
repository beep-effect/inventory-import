import { describe, expect, it } from "@effect/vitest"

import { VerifiedTextAnchorError } from "@beep/text/VerifiedTextAnchor"

describe("@beep/text tagged-error declared equivalence", () => {
  it("compares verified text-anchor errors by declared fields", () => {
    const same = VerifiedTextAnchorError.equivalence
    const first = VerifiedTextAnchorError.fromReason("QuoteMismatch")
    const second = VerifiedTextAnchorError.fromReason("QuoteMismatch")
    const different = VerifiedTextAnchorError.fromReason("StaleSource")

    expect(same(first, second)).toBe(true)
    expect(same(first, different)).toBe(false)
  })
})
