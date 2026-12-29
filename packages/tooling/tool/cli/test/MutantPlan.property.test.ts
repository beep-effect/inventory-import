/**
 * The parts of a night's mutants: whatever the mutants weigh and however many parts there are, every mutant is in
 * exactly one part, one with no time on record included. The schemas of a comparing run's file generate only valid
 * values (SF-7).
 *
 * @packageDocumentation
 */

import { describe, expect, it, prop } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { nightIn, nightOf, partOf, partOn } from "../src/commands/Mutants/MutantPlan.rules.ts"
import { Holder, JudgeMode, Mutant, Observation, ObservedFile } from "../src/commands/Mutants/Mutants.schema.ts"
import { generates } from "./support/properties.ts"

generates({ name: "JudgeMode", schema: JudgeMode })
generates({ name: "Observation", schema: Observation })
generates({ name: "ObservedFile", schema: ObservedFile })

const stories = ["test/Shop.story.test.ts", "test/Till.story.test.ts"]

/** What a part is dealt by: what holds a mutant, on which file, and the seconds on record. */
class Weighed extends S.Opaque<Weighed, { readonly brand: unique symbol }>()(
  S.Struct({
    expect: Holder,
    file: S.Literals(["Shop", "Till", "Gone"]),
    seconds: S.Option(S.Int.check(S.isBetween({ minimum: 0, maximum: 2000 })))
  })
) {}

const mutantOf = (input: { readonly weighed: Weighed; readonly at: number }) =>
  Mutant.make({
    key: `mutant-${input.at}`,
    target: "Shop",
    kind: "Check",
    file: "src/Shop.ts",
    anchors: ["Sold"],
    until: O.none(),
    old: "sold",
    new: "sale",
    proof: O.some(`test/${input.weighed.file}.prove.test.ts`),
    expect: input.weighed.expect,
    trialRules: [],
    trialStories: [`${input.weighed.file}: a sale is labelled`],
    seconds: O.map(input.weighed.seconds, Duration.seconds)
  })

prop(
  "every mutant is in exactly one part",
  [
    Arbitrary.schema(S.Array(Weighed).check(S.isMaxLength(60))),
    Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 60 }))),
    Arbitrary.schema(JudgeMode)
  ],
  ([given, total, judge]) => {
    const mutants = A.map(given, (weighed, at) => mutantOf({ weighed, at }))
    const parts = A.makeBy(total, (at) => partOf({ mutants, stories, judge, part: { index: at + 1, total } }))
    const keysOf = (list: ReadonlyArray<Mutant>) =>
      A.sort(
        A.map(list, (mutant) => mutant.key),
        Order.String
      )
    expect(keysOf(A.flatten(parts))).toEqual(keysOf(mutants))
  }
)

prop(
  "a rotation takes every part once in as many days as it has parts",
  [
    Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 60 }))),
    Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 40_000 })))
  ],
  ([total, day]) => {
    const taken = A.makeBy(total, (after) => partOn({ turn: { index: O.none(), total }, day: day + after }).index)
    expect(A.sort(taken, Order.Number)).toEqual(A.range(1, total))
  }
)

prop(
  "a night's number is read as it is written, and the next one takes another part",
  [
    Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 1_000_000 }))),
    Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 2, maximum: 60 })))
  ],
  ([night, total]) => {
    expect(nightIn(`${night}`)).toEqual(O.some(night))
    const partOf = (day: number) => partOn({ turn: { index: O.none(), total }, day })
    expect(partOf(night + 1)).not.toEqual(partOf(night))
  }
)

describe("the night a run belongs to", () => {
  const nightAt = (instant: string) =>
    DateTime.makeUnsafe(instant).pipe(DateTime.toEpochMillis, Duration.millis, nightOf)

  it.each([
    { when: "two runs start on one date", first: "2026-12-13T00:19:00Z", second: "2026-12-13T23:55:00Z" },
    { when: "a date has no run", first: "2026-12-09T23:33:00Z", second: "2026-12-11T01:44:00Z" }
  ])("is the next one when $when", ({ first, second }) => {
    expect(nightAt(second)).toBe(nightAt(first) + 1)
  })

  it("does not change when the run crosses midnight", () => {
    expect(nightAt("2026-12-14T00:20:00Z")).toBe(nightAt("2026-12-13T23:55:00Z"))
  })
})

describe("a comparing run's file", () => {
  it.effect(
    "keeps the stories and the seconds, and leaves the seconds out where the evidence held nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const observed = ObservedFile.make({
        folder: "packages/shop/domain",
        mutants: [
          Observation.make({
            key: "sell-label",
            rules: [],
            stories: ["Shop: a sale is labelled"],
            seconds: O.some(Duration.millis(4500))
          }),
          Observation.make({ key: "sell-unread", rules: ["NeverNegative"], stories: [], seconds: O.none() })
        ]
      })
      yield* new TestSchema.Asserts(ObservedFile.FromJson)
        .encoding()
        .succeedEffect(
          observed,
          '{"folder":"packages/shop/domain","mutants":[{"key":"sell-label","rules":[],"stories":["Shop: a sale is labelled"],"seconds":4.5},{"key":"sell-unread","rules":["NeverNegative"],"stories":[]}]}'
        )
    })
  )
})
