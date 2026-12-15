import { expect, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { Gate } from "@beep/epistemics/Assessments"
import { makeAssessmentArrows, makeAssessments } from "@beep/epistemics/Assessments"

import { $T } from "./support/identity.ts"

const coordinates = { left: S.FiniteFromString, right: S.FiniteFromString }
const arrows = makeAssessmentArrows({ identity: $T, coordinates })
const Assessments = makeAssessments({ identity: $T, coordinates })
const LeftAssessment = Assessments.fields.left
const RightAssessment = Assessments.fields.right
const initial = Assessments.make({
  left: LeftAssessment.cases.Assessed.make({ value: 1 }),
  right: RightAssessment.cases.Assessed.make({ value: 2 })
})
const gate: Gate<typeof coordinates> = {
  name: "positive-coordinates",
  version: "1",
  requiredCoordinates: HashSet.fromIterable<keyof typeof coordinates>(["left", "right"]),
  order: { left: Num.Order, right: Num.Order },
  passes: (record) =>
    LeftAssessment.guards.Assessed(record.left) &&
    RightAssessment.guards.Assessed(record.right) &&
    record.left.value >= 0 &&
    record.right.value >= 0
}

const counting = (): { readonly gate: Gate<typeof coordinates>; readonly calls: () => number } => {
  let calls = 0
  return {
    gate: Struct.assign(gate, {
      passes: () => {
        calls += 1
        return true
      }
    }),
    calls: () => calls
  }
}

it("L4-6 every declared coordinate is required at decode", () => {
  assertFalse(S.is(Assessments)({ left: initial.left }))
})

it.effect(
  "L4-6 malformed encoded values preserve the original record and invoke the gate zero times",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const counted = counting()
    const result = yield* arrows.updateAssessment({
      record: initial,
      coordinate: "left",
      input: "not-a-number",
      gate: counted.gate
    })
    assertTrue(arrows.UpdateResult.guards.Invalid(result))
    deepStrictEqual(result.record, initial)
    expect(counted.calls()).toBe(0)
  })
)

it.effect(
  "L4-6 unknown coordinates and failed transitions are no-ops before gate side effects",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    // literal-case: the absence reason is the schema kit's own word
    const unknown = Assessments.make(
      Struct.assign(initial, { right: RightAssessment.cases.Unassessed.make({ reason: "unavailable" }) })
    )
    const counted = counting()
    const absent = yield* arrows.updateAssessment({
      record: unknown,
      coordinate: "left",
      input: "5",
      gate: counted.gate
    })
    assertTrue(arrows.UpdateResult.guards.Refused(absent))
    deepStrictEqual(absent.record, unknown)
    expect(counted.calls()).toBe(0)
    const refused = yield* arrows.updateAssessment({ record: initial, coordinate: "left", input: "-1", gate })
    assertTrue(arrows.UpdateResult.guards.Refused(refused))
    deepStrictEqual(refused.record, initial)
  })
)

it.effect.prop(
  "L4-6 independent encoded coordinate updates commute under the actual owner gate",
  [
    S.Tuple([
      S.Int.check(S.isBetween({ minimum: 0, maximum: 100 })),
      S.Int.check(S.isBetween({ minimum: 0, maximum: 100 }))
    ])
  ],
  Effect.fnUntraced(function* ([[left, right]]): Effect.fn.Return<void> {
    const one = yield* arrows.updateAssessment({ record: initial, coordinate: "left", input: `${left}`, gate })
    const lr = yield* arrows.updateAssessment({ record: one.record, coordinate: "right", input: `${right}`, gate })
    const two = yield* arrows.updateAssessment({ record: initial, coordinate: "right", input: `${right}`, gate })
    const rl = yield* arrows.updateAssessment({ record: two.record, coordinate: "left", input: `${left}`, gate })
    assertTrue(arrows.UpdateResult.guards.Updated(lr))
    assertTrue(arrows.UpdateResult.guards.Updated(rl))
    expect(lr.record).toEqual(rl.record)
    expect(lr.record.left).toEqual(LeftAssessment.cases.Assessed.make({ value: left }))
    expect(lr.record.right).toEqual(RightAssessment.cases.Assessed.make({ value: right }))
  })
)

it.prop(
  "L4-6 the fixture owner gate is monotone under its declared coordinate orders including ties",
  [
    S.Tuple([
      S.Int.check(S.isBetween({ minimum: -10, maximum: 10 })),
      S.Int.check(S.isBetween({ minimum: 0, maximum: 10 }))
    ])
  ],
  ([[value, delta]]) => {
    const lower = Assessments.make({
      left: LeftAssessment.cases.Assessed.make({ value }),
      right: RightAssessment.cases.Assessed.make({ value })
    })
    const upper = Assessments.make({
      left: LeftAssessment.cases.Assessed.make({ value: value + delta }),
      right: RightAssessment.cases.Assessed.make({ value: value + delta })
    })
    expect(gate.order.left(value, value + delta)).toBeLessThanOrEqual(0)
    expect(!gate.passes(lower) || gate.passes(upper)).toBe(true)
  }
)
