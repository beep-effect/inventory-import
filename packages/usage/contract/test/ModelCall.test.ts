/**
 * The model call purpose schema generates only values it accepts (schema-first rule SF-7), and holds exactly the
 * three purposes of `inv:ModelCallPurposeScheme`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Order from "effect/Order"
import * as S from "effect/Schema"

import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"

describe("ModelCallPurpose", () => {
  it.prop(
    "generates only valid values",
    [Arbitrary.schema(ModelCallPurpose)],
    ([value]) => {
      expect(S.is(ModelCallPurpose)(value)).toBe(true)
    },
    { arbitrary: { runs: 50 } }
  )

  it("is the three purposes, and nothing else", () => {
    expect(A.sort(ModelCallPurpose.literals, Order.String)).toEqual(["check", "suggest", "view"])
    expect(A.map(["view", "check", "suggest", "other", ""], S.is(ModelCallPurpose))).toEqual([
      true,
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
