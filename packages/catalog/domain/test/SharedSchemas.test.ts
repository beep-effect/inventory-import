/**
 * catalog-domain's shared schemas include a row's `below` text, an act's `undoneAt` and an import's confirm-plan
 * history each read as a union and written back as the bytes stored today; an item's instance and a write's mark read
 * into their parts. Order 6: a stored part, 0 for a row of one item, read as an Option.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import {
  PlanHistory,
  PlanHistoryFromStored,
  RecordedPlans,
  UnrecordedPlanText,
  UnrecordedPlans,
  planToken,
  unrecordedPlanHistory
} from "@inventory/catalog-domain/Import/values/ConfirmPlanHistory.value"
import { CreateVersion, CreatedRow } from "@inventory/catalog-domain/Item/values/CreateVersion.value"
import { ItemInstanceId } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { WriteMark } from "@inventory/catalog-domain/Item/values/WritePlace.value"
import {
  ActStanding,
  ActStandingFromUndoneAt,
  InForce,
  Undone
} from "@inventory/catalog-domain/values/ActStanding.value"
import {
  BelowState,
  BelowStateFromText,
  CUT,
  CutBelow,
  CutText,
  NothingBelow,
  SealedBelow,
  SealedHistoryText
} from "@inventory/catalog-domain/values/Below.value"
import { HeldChange } from "@inventory/catalog-domain/values/Change.value"
import { Level, letGo, noLevel, seal } from "@inventory/catalog-domain/values/Level.value"
import {
  KeptLevel,
  LetGo,
  LevelState,
  LevelStateFromLevel,
  NoLevel
} from "@inventory/catalog-domain/values/LevelState.value"
import { optionalPart, splitPartOf } from "@inventory/catalog-domain/values/SplitPart.value"
import { WritePlace } from "@inventory/kernel/EventPlace"

import { itemKeyOf } from "../src/Item/ItemText.schema.ts"

describe("a row's below text", () => {
  it.effect(
    "reads both history sentinels and writes back the current one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const level = Level.make(
        Struct.assign(noLevel, { change: 4, by: "Dana", step: "row-7", madeOn: 2, label: "Typed" })
      )
      const sealed = seal({ level, below: "" })
      const sealedLetGo = seal({ level: letGo, below: CUT })
      const asserts = new TestSchema.Asserts(BelowStateFromText)
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect("", NothingBelow.make({}))
      yield* decoding.succeedEffect("cut", CutBelow.make({}))
      yield* decoding.succeedEffect("Cut", CutBelow.make({}))
      expect(CutText.is("cut")).toBe(true)
      expect(CutText.is("Cut")).toBe(true)
      expect(CutText.is(sealed)).toBe(false)
      yield* decoding.succeedEffect(sealed, SealedBelow.make({ seal: sealed }))
      yield* decoding.succeedEffect(sealedLetGo, SealedBelow.make({ seal: sealedLetGo }))
      assertNone(BelowStateFromText.decodeOption("cuts"))
      const encoding = asserts.encoding()
      yield* encoding.succeedEffect(NothingBelow.make({}), "")
      yield* encoding.succeedEffect(CutBelow.make({}), "Cut")
      yield* encoding.succeedEffect(SealedBelow.make({ seal: sealed }), sealed)
    })
  )

  it("canonicalizes the old terminal sentinel before the lock reads it and preserves payload text", () => {
    const history = (below: string): string => seal({ level: noLevel, below: seal({ level: letGo, below }) })
    expect(SealedHistoryText.decodeUnknownOption(history("cut"))).toEqual(O.some(history("Cut")))
    expect(SealedHistoryText.encodeOption(history("cut"))).toEqual(O.some(history("Cut")))
    expect(SealedHistoryText.decodeUnknownOption(history("Cut"))).toEqual(O.some(history("Cut")))
    expect(SealedHistoryText.decodeUnknownOption(history(""))).toEqual(O.some(history("")))
    const flags = (text: string): string =>
      seal({
        level: Level.make(Struct.assign(noLevel, { flags: text, flagsSize: text.length })),
        below: ""
      })
    expect(SealedHistoryText.decodeUnknownOption(flags("cut"))).toEqual(O.some(flags("cut")))
  })

  it("is a union read with its own match", () => {
    new TestSchema.Asserts(BelowState).arbitrary().verifyGeneration()
    const words = BelowState.match({ Nothing: () => "nothing", Cut: () => "let go", Sealed: ({ seal }) => seal })
    expect(A.map([NothingBelow.make({}), CutBelow.make({}), SealedBelow.make({ seal: "3:1" })], words)).toEqual([
      "nothing",
      "let go",
      "3:1"
    ])
  })
})

describe("an act's undoneAt", () => {
  it.effect(
    "reads 0 as in force and a change as the change that undid it, and writes back the same number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(ActStandingFromUndoneAt)
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect(0, InForce.make({}))
      yield* decoding.succeedEffect(7, Undone.make({ at: 7 }))
      const encoding = asserts.encoding()
      yield* encoding.succeedEffect(InForce.make({}), 0)
      yield* encoding.succeedEffect(Undone.make({ at: 7 }), 7)
    })
  )

  it("refuses a negative number and generates only standings it reads", () => {
    assertNone(ActStandingFromUndoneAt.decodeOption(-1))
    new TestSchema.Asserts(ActStanding).arbitrary().verifyGeneration()
    assertTrue(ActStanding.guards.InForce(InForce.make({})))
    assertFalse(ActStanding.guards.InForce(Undone.make({ at: 2 })))
  })
})

describe("what lies under a row's decision", () => {
  it.effect(
    "reads noLevel as nothing, letGo as a level let go and a level from change 1 as kept, and writes back the same fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const level = Level.make(
        Struct.assign(noLevel, {
          change: 4,
          by: "Dana",
          step: "row-7",
          madeOn: 2,
          label: "Typed",
          bySize: 4
        })
      )
      const kept = KeptLevel.make(Struct.assign(level, {}))
      const asserts = new TestSchema.Asserts(LevelStateFromLevel)
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect(Struct.assign(noLevel, {}), NoLevel.make({}))
      yield* decoding.succeedEffect(Struct.assign(letGo, {}), LetGo.make({}))
      yield* decoding.succeedEffect(Struct.assign(level, {}), kept)
      const encoding = asserts.encoding()
      yield* encoding.succeedEffect(NoLevel.make({}), Struct.assign(noLevel, {}))
      yield* encoding.succeedEffect(LetGo.make({}), Struct.assign(letGo, {}))
      yield* encoding.succeedEffect(kept, Struct.assign(level, {}))
    })
  )

  it("refuses a change of 0 or -1 with texts and a change below -1, and generates only states it reads", () => {
    assertNone(LevelStateFromLevel.decodeOption(Struct.assign(noLevel, { by: "Dana", bySize: 4 })))
    assertNone(LevelStateFromLevel.decodeOption(Struct.assign(letGo, { label: "Typed", labelSize: 5 })))
    assertNone(LevelStateFromLevel.decodeOption(Struct.assign(noLevel, { change: -2 })))
    new TestSchema.Asserts(LevelState).arbitrary().verifyGeneration()
    const words = LevelState.match({ None: () => "none", LetGo: () => "let go", Kept: ({ change }) => `${change}` })
    expect(
      A.map([NoLevel.make({}), LetGo.make({}), KeptLevel.make(Struct.assign(noLevel, { change: 3 }))], words)
    ).toEqual(["none", "let go", "3"])
  })
})

describe("the change a row holds", () => {
  it.effect(
    "reads 0 as none and a change as the decision it names, and writes back the same number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(HeldChange)
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect(0, O.none())
      yield* decoding.succeedEffect(3, O.some(3))
      const encoding = asserts.encoding()
      yield* encoding.succeedEffect(O.none(), 0)
      yield* encoding.succeedEffect(O.some(3), 3)
    })
  )

  it("refuses a negative number and generates only what it reads", () => {
    assertNone(HeldChange.decodeOption(-1))
    new TestSchema.Asserts(S.toType(HeldChange)).arbitrary().verifyGeneration()
  })
})

describe("an import's confirm-plan history", () => {
  const recorded = { accepted: `${planToken("p-1")}${planToken("p-2")}`, fenced: planToken("p-3") }
  const unrecorded = { accepted: unrecordedPlanHistory, fenced: planToken("p-4") }

  it.effect(
    "reads both unknown-history sentinels and writes back the current one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(PlanHistoryFromStored)
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect(recorded, RecordedPlans.make({ accepted: ["p-1", "p-2"], fenced: ["p-3"] }))
      yield* decoding.succeedEffect(unrecorded, UnrecordedPlans.make({ fenced: ["p-4"] }))
      yield* decoding.succeedEffect(
        { ...unrecorded, accepted: "unrecorded" },
        UnrecordedPlans.make({ fenced: ["p-4"] })
      )
      expect(UnrecordedPlanText.is("unrecorded")).toBe(true)
      expect(UnrecordedPlanText.is("Unrecorded")).toBe(true)
      expect(UnrecordedPlanText.is(recorded.accepted)).toBe(false)
      yield* decoding.succeedEffect({ accepted: "", fenced: "" }, RecordedPlans.make({ accepted: [], fenced: [] }))
      const encoding = asserts.encoding()
      yield* encoding.succeedEffect(RecordedPlans.make({ accepted: ["p-1", "p-2"], fenced: ["p-3"] }), recorded)
      yield* encoding.succeedEffect(UnrecordedPlans.make({ fenced: ["p-4"] }), {
        ...unrecorded,
        accepted: "Unrecorded"
      })
    })
  )

  it("refuses a text that is not plan tokens, and generates only histories it reads", () => {
    assertNone(PlanHistoryFromStored.decodeOption({ accepted: "plan:p-1", fenced: "" }))
    assertNone(PlanHistoryFromStored.decodeOption({ accepted: "", fenced: "|plan:|" }))
    new TestSchema.Asserts(PlanHistory).arbitrary().verifyGeneration()
  })
})

describe("an item's instance and a write's mark", () => {
  it("generates valid item instances and write marks", () => {
    new TestSchema.Asserts(ItemInstanceId).arbitrary().verifyGeneration()
    new TestSchema.Asserts(WriteMark).arbitrary().verifyGeneration()
  })

  it.effect(
    "read into their parts, a SKU's key with a / or a : still whole, and write back the same text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const instance = "org-1/A/B:2"
      expect(itemKeyOf({ organizationId: "org-1", sku: "A/B:2" })).toBe(instance)
      const instanceAsserts = new TestSchema.Asserts(ItemInstanceId)
      yield* instanceAsserts.decoding().succeedEffect(instance, ["org-1", "/", "A/B:2"])
      yield* instanceAsserts.encoding().succeedEffect(["org-1", "/", "A/B:2"], instance)
      const markAsserts = new TestSchema.Asserts(WriteMark)
      const place = WritePlace.make({ stream: instance, seq: 3 })
      yield* markAsserts.decoding().succeedEffect(`${instance}:3`, place)
      yield* markAsserts.encoding().succeedEffect(place, `${instance}:3`)
    })
  )

  it("refuses an instance with no organization's id and a mark with no event's number", () => {
    assertNone(ItemInstanceId.decodeOption("/BLT-1"))
    assertNone(WriteMark.decodeOption("org-1/BLT-1:0"))
  })
})

describe("the version a create gives an item", () => {
  it("generates valid create versions", () => {
    new TestSchema.Asserts(CreateVersion).arbitrary().verifyGeneration()
  })

  it.effect(
    "writes the confirm, row and part as confirm/row/part, and reads the same text back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(CreateVersion)
      const created = CreatedRow.make({ confirm: "c-1", row: 12, part: 0 })
      yield* asserts.encoding().succeedEffect(created, "c-1/12/0")
      yield* asserts.decoding().succeedEffect("c-1/12/0", created)
      yield* asserts.decoding().succeedEffect("c-1/12/2", CreatedRow.make({ confirm: "c-1", row: 12, part: 2 }))
    })
  )

  it("refuses a version with no confirm or a row not in digits", () => {
    assertNone(CreateVersion.decodeOption("/12/0"))
    assertNone(CreateVersion.decodeOption("c-1/012/0"))
  })
})

describe("a stored part", () => {
  it.effect(
    "reads 0 as a row of one item and any other number as the part, and writes back the same number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(optionalPart(S.Int.check(S.isGreaterThanOrEqualTo(0))))
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect(0, O.none())
      yield* decoding.succeedEffect(2, O.some(2))
      const encoding = asserts.encoding()
      yield* encoding.succeedEffect(O.none(), 0)
      yield* encoding.succeedEffect(O.some(2), 2)
    })
  )

  it("refuses what its part refuses and a part of 0 written as one, as the predicate the rules use says", () => {
    const fromZero = optionalPart(S.Int.check(S.isGreaterThanOrEqualTo(0)))
    assertNone(S.decodeOption(fromZero)(-1))
    assertNone(O.some(0).pipe(S.encodeOption(fromZero)))
    assertNone(splitPartOf(0))
    expect(splitPartOf(3)).toEqual(O.some(3))
  })
})
