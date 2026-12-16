import { describe, expect, it } from "@effect/vitest"
import * as S from "effect/Schema"

import { LangExtractError } from "@beep/langextract/Extraction/Extraction"
import { VerifiedSpanError } from "@beep/langextract/VerifiedSpan/VerifiedSpan"

const expectDeclaredEquivalence = <Schema extends S.Top>(cases: {
  readonly schema: Schema
  readonly first: Schema["Type"]
  readonly second: Schema["Type"]
  readonly different: Schema["Type"]
}): void => {
  const same = S.toEquivalence(cases.schema)

  expect(same(cases.first, cases.second)).toBe(true)
  expect(same(cases.first, cases.different)).toBe(false)
}

describe("@beep/langextract tagged-error declared equivalence", () => {
  it("compares extraction and verified-span failures by declared fields", () => {
    expectDeclaredEquivalence({
      schema: LangExtractError,
      first: LangExtractError.fromReason("ModelOutputParseFailed", { message: "Could not parse output." }),
      second: LangExtractError.fromReason("ModelOutputParseFailed", { message: "Could not parse output." }),
      different: LangExtractError.fromReason("ModelOutputSchemaInvalid", { message: "Output schema was invalid." })
    })
    expectDeclaredEquivalence({
      schema: VerifiedSpanError,
      first: VerifiedSpanError.fromReason("Ambiguous"),
      second: VerifiedSpanError.fromReason("Ambiguous"),
      different: VerifiedSpanError.fromReason("NotFound")
    })
  })
})
