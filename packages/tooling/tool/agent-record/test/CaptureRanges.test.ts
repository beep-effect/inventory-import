/**
 * Readings of one file from one place are cut into pieces, each once and with every reading that holds it, and two
 * that disagree give none. Every text here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { nestedPieces, startsWith } from "../src/CaptureRanges.rules.ts"

const bytesOf = (text: string) => new TextEncoder().encode(text)

/** Each piece as its text, with the names of the readings that hold it. */
const cut = (readings: ReadonlyArray<readonly [string, string]>) =>
  nestedPieces(A.map(readings, ([owner, text]) => ({ owner, bytes: bytesOf(text) }))).pipe(
    O.map(A.map(({ bytes, owners }) => [new TextDecoder().decode(bytes), owners] as const))
  )

describe("readings of one file from one place", () => {
  it("are cut where a shorter one ends, whatever order they came in", () => {
    assertSome(
      cut([
        ["third", "one two three"],
        ["first", "one"],
        ["second", "one two"]
      ]),
      [
        ["one", ["first", "second", "third"]],
        [" two", ["second", "third"]],
        [" three", ["third"]]
      ]
    )
  })

  it("give one piece when they hold the same text, and none for an empty one", () => {
    assertSome(
      cut([
        ["first", "one"],
        ["empty", ""],
        ["second", "one"]
      ]),
      [["one", ["first", "second"]]]
    )
  })

  it("give nothing when one does not begin with a shorter one", () => {
    assertNone(
      cut([
        ["first", "one"],
        ["second", "two and more"]
      ])
    )
    assertNone(
      cut([
        ["first", "one"],
        ["second", "two"]
      ])
    )
  })

  it("begin with a shorter one only when they hold all of it", () => {
    assertTrue(startsWith({ longer: bytesOf("one two"), shorter: bytesOf("one") }))
    assertTrue(!startsWith({ longer: bytesOf("one"), shorter: bytesOf("one two") }))
  })
})
