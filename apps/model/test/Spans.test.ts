/** Pure span snapshot and privacy-detector coverage. */

import { expect, it } from "@effect/vitest"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { personalAttributes, spanFixture } from "./support/spans.ts"

const { Recorded } = spanFixture

it("detects an email inside an object-valued attribute", () => {
  const email = "dana.ferreira@example.test"
  const profile = { contact: { email } }
  expect(personalAttributes(email)(["mem_dana", "editor", "org_prairie", profile])).toEqual([profile])
})

it("describes the counted field on the enclosing key", () => {
  expect(S.resolveAnnotationsKey(Recorded.fields.counted)?.description).toBe("Change in call counters during the test")
})

it("generates valid Recorded values", () => {
  new TestSchema.Asserts(Recorded).arbitrary().verifyGeneration()
})
