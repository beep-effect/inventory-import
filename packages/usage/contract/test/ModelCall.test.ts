/**
 * The {@link ModelCallPurpose} schema generates only values it accepts (schema-first rule SF-7)
 * and accepts only View, Suggest and Score. Check belongs to the stored event.
 * The limit test checks {@link dailyModelCalls}.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Order from "effect/Order"
import * as TestSchema from "effect/testing/TestSchema"

import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"

describe("ModelCallPurpose", () => {
  it("generates only valid values", () => {
    new TestSchema.Asserts(ModelCallPurpose).arbitrary().verifyGeneration({ runs: 50 })
  })

  it("is the three purposes a call is sent with, and nothing else", () => {
    expect(A.sort(ModelCallPurpose.literals, Order.String)).toEqual(["Score", "Suggest", "View"])
    expect(A.map(["View", "Check", "Suggest", "Score", "other", ""], ModelCallPurpose.is)).toEqual([
      true,
      false,
      true,
      true,
      false,
      false
    ])
  })
})

describe("dailyModelCalls", () => {
  it("is forty", () => {
    expect(dailyModelCalls).toBe(40)
  })
})
