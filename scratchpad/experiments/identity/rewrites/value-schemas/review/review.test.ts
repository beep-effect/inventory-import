import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as R from "effect/Record"

import * as OriginalStanding from "@inventory/review/Region/values/RowStanding.value"
import * as OriginalProgress from "@inventory/review/SavedProgress/values/SavedProgress.value"

import { bothWays, decodedCount, descriptionOf, idOf, jsonSchemaOf } from "../same.ts"
import { RowStanding, RowStandingKind } from "./RowStanding.value.ts"
import { SavedProgress } from "./SavedProgress.value.ts"

describe("review/RowStanding: a LiteralKit and the tagged union its static builds, over S.suspend fields", () => {
  it("names both <package>/<Name>, where the original had them under the file it was split from", () => {
    expect(idOf(RowStandingKind)).toBe("@inventory/review/RowStandingKind")
    expect(idOf(RowStanding)).toBe("@inventory/review/RowStanding")
    expect(idOf(OriginalStanding.RowStanding)).toBe("@beep/inventory/review/ReviewRegion/RowStanding")
    expect(descriptionOf(RowStanding)).toBe(descriptionOf(OriginalStanding.RowStanding))
    // Each case is a struct of its own, unnamed in both.
    expect(R.map(RowStanding.cases, idOf)).toEqual(R.map(OriginalStanding.RowStanding.cases, idOf))
  })

  it("keeps the statics its callers use: the kit's toTaggedUnion, then match, matchOrElse and guards", () => {
    const leftOut = RowStanding.cases.leftOut.make({ reason: "A copy of row 3", problem: O.none() })
    expect(RowStanding.match(leftOut, { open: () => 0, problem: () => 1, leftOut: () => 2, stored: () => 3 })).toBe(2)
    expect(RowStanding.matchOrElse(leftOut, { leftOut: (standing) => O.some(standing.reason) }, () => O.none())).toEqual(
      O.some("A copy of row 3")
    )
    expect(RowStanding.guards.leftOut(leftOut)).toBe(true)
    expect(RowStanding.guards.stored(leftOut)).toBe(false)
    expect(RowStandingKind.is.stored("stored")).toBe(true)
    expect(RowStandingKind.Enum.leftOut).toBe("leftOut")
  })

  it("reads and writes what the original does", () => {
    const inputs = [
      { kind: "open" },
      { kind: "stored" },
      { kind: "leftOut", reason: "kept row 3", problem: O.none() },
      { kind: "leftOut", reason: 3, problem: O.none() },
      { kind: "problem", blocked: O.none() },
      { kind: "gone" }
    ]
    const [before, after] = bothWays([OriginalStanding.RowStanding, RowStanding], inputs)
    expect(after).toEqual(before)
    expect(decodedCount(after)).toBe(3)
  })
})

describe("review/SavedProgress: an S.Opaque class, constructor defaults, a decoding default and a static", () => {
  const savedAt = DateTime.makeUnsafe("2026-12-03T10:00:00.000Z")

  it("is named <package>/SavedProgress and keeps its description", () => {
    expect(idOf(SavedProgress)).toBe("@inventory/review/SavedProgress")
    expect(idOf(OriginalProgress.SavedProgress)).toBe("@beep/inventory/review/SavedProgress/SavedProgress")
    expect(descriptionOf(SavedProgress)).toBe(descriptionOf(OriginalProgress.SavedProgress))
  })

  it("keeps make with every constructor default, and the static first", () => {
    const first = SavedProgress.first(savedAt)
    expect(first).toEqual(OriginalProgress.SavedProgress.first(savedAt))
    expect([first.version, first.step, first.file, first.review, first.unticked, first.decided, first.needed]).toEqual([
      1,
      "upload",
      O.none(),
      O.none(),
      {},
      0,
      0
    ])
    expect(SavedProgress.make({ savedAt, decided: 3 }).decided).toBe(3)
  })

  it("reads and writes what the original does: a missing unticked reads as {}, an empty one is not written", () => {
    const base = { version: 1, step: "review", file: null, review: null, decided: 2, needed: 7, savedAt: "2026-12-03T10:00:00.000Z" }
    const inputs = [
      base,
      { ...base, unticked: {} },
      { ...base, unticked: { "fix-1": ["row-3"] } },
      { ...base, version: 2 },
      { ...base, decided: -1 },
      { ...base, step: "Not A Step" }
    ]
    const [before, after] = bothWays([OriginalProgress.SavedProgress, SavedProgress], inputs)
    expect(after).toEqual(before)
    expect(decodedCount(after)).toBe(3)
  })

  it("is one $defs entry keyed by its identifier", () => {
    const { ref, defs } = jsonSchemaOf(SavedProgress)
    expect(ref).toBe("#/$defs/@inventory~1review~1SavedProgress")
    expect(defs).toContain("@inventory/review/SavedProgress")
  })
})
