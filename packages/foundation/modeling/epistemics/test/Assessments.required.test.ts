import { expect, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import type { Gate } from "@beep/epistemics/Assessments"
import { makeAssessmentArrows } from "@beep/epistemics/Assessments"

import { $T } from "./support/identity.ts"

const coordinates: R.ReadonlyRecord<string, typeof S.Int> = { score: S.Int }
const arrows = makeAssessmentArrows({ identity: $T, coordinates })
const Assessed = S.TaggedStruct("Assessed", { value: S.Int })
const initial = arrows.Assessments.make({ score: Assessed.make({ value: 0 }) })
const gateRequiring = (required: ReadonlyArray<string>): Gate<typeof coordinates> => ({
  name: "score-gate",
  version: "1",
  requiredCoordinates: HashSet.fromIterable(required),
  order: { score: Num.Order },
  passes: () => true
})

it.effect(
  "L4-6 a gate requiring an undeclared coordinate refuses even when its predicate accepts",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const refused = yield* arrows.updateAssessment({
      record: initial,
      coordinate: "score",
      input: 1,
      gate: gateRequiring(["score", "missing"])
    })
    assertTrue(arrows.UpdateResult.guards.Refused(refused))
    deepStrictEqual(refused.record, initial)
    const updated = yield* arrows.updateAssessment({
      record: initial,
      coordinate: "score",
      input: 1,
      gate: gateRequiring(["score"])
    })
    assertTrue(arrows.UpdateResult.guards.Updated(updated))
  })
)
