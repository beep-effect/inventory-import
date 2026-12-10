/**
 * The import's change numbers keep 0 for "none": `confirmedAt` (no confirm stands), `topGroup` (no act on a group in
 * force) and `lastGroup` (no act on a group yet). The screens ask the model's own readers (`confirmStands` and
 * `hasGroupInForce` of the import's state, `ImportStatus.computed`) and never compare one of these numbers with 0
 * themselves: a second reading of the rule lets the take-back button and the step the address opens on disagree with
 * the model. Every source file of the catalog screens is read as text, as the build imports it, so no test reads the
 * disk itself.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

/** Every source file of the catalog screens, by its path from this test, as text. */
const sources = import.meta.glob<string>("../../src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true })

/** A comparison of `confirmedAt`, `topGroup` or `lastGroup` with 0, whichever side the 0 is on. */
const comparedWithZero =
  /\b(?:confirmedAt|topGroup|lastGroup)\s*(?:[!=]==?|[<>]=?)\s*0(?![\w.])|(?<![\w.])0\s*(?:[!=]==?|[<>]=?)\s*[\w.?!]*\b(?:confirmedAt|topGroup|lastGroup)\b/

/** Each line of one file that compares a change number with 0, as its file, its line number and its text. */
const comparisonsIn = ([path, text]: readonly [string, string]): ReadonlyArray<string> =>
  A.flatMap(A.fromIterable(Str.linesIterator(text)), (line, index) =>
    comparedWithZero.test(line) ? [`${path}:${index + 1}: ${line}`] : []
  )

describe("the catalog screens' reading of the import's change numbers", () => {
  it("reads the screens' source, a file that names a change number among it", () => {
    assertSome(O.map(R.get(sources, "../../src/Result/ResultStep.rules.ts"), Str.includes("confirmedAt")), true)
  })

  it.each([
    "s.confirmedAt !== 0",
    "if (state.topGroup === 0) return",
    "read.lastGroup > 0 ? a : b",
    "0 < view.lastGroup",
    "0 === s.confirmedAt",
    "x.topGroup == 0"
  ])("finds the comparison in %s", (line) => {
    expect(comparedWithZero.test(line)).toBe(true)
  })

  it.each([
    "read.lastGroup <= command.sawGroup",
    "state.writtenAt === state.confirmedAt",
    "undone: { row: 3 }, lastGroup: 4, opening: 0,",
    "s.confirmedAt === 10",
    "10 === s.topGroup",
    "s.topGroup === 0.5"
  ])("passes over %s, which compares no change number with 0", (line) => {
    expect(comparedWithZero.test(line)).toBe(false)
  })

  it("never compares confirmedAt, topGroup or lastGroup with 0", () => {
    expect(A.flatMap(R.toEntries(sources), comparisonsIn)).toEqual([])
  })
})
