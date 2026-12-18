/**
 * A preview stage and its pull request number identify one another.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as TestSchema from "effect/testing/TestSchema"

import { PreviewIssueNumber } from "@beep/infra/Stage"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

roundTrips({ name: "PreviewIssueNumber", schema: PreviewIssueNumber })

it.effect("reads the largest nine-digit pull request number", () =>
  new TestSchema.Asserts(PreviewIssueNumber).decoding().succeedEffect("pr-999999999", 999_999_999)
)

it("rejects other stages and noncanonical pull request numbers", () => {
  for (const stage of ["prod", "staging", "pr-0", "pr-042", "pr-42x", "pr-1000000000"]) {
    assertNone(PreviewIssueNumber.decodeOption(stage))
  }
})
