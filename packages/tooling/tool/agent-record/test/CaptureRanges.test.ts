/**
 * Readings of one file from one place are told as the texts they hold: those that agree as one, cut into pieces that
 * name every reading that holds them, and two that disagree as two. Every text here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"

import { storiesOf } from "../src/CaptureRanges.rules.ts"

/** Each story as the offset it reaches and its pieces: their text, with the names of the readings that hold it. */
const told = (readings: ReadonlyArray<readonly [name: string, to: number, text: string]>) =>
  A.map(
    storiesOf(A.map(readings, ([owner, to, text]) => ({ owner, to, bytes: new TextEncoder().encode(text) }))),
    ({ to, pieces }) => ({
      to,
      pieces: A.map(pieces, ({ bytes, owners }) => [new TextDecoder().decode(bytes), owners])
    })
  )

describe("readings of one file from one place", () => {
  it("are one story cut where a shorter one ends, whatever order they came in", () => {
    deepStrictEqual(
      told([
        ["third", 13, "one two three"],
        ["first", 3, "one"],
        ["second", 7, "one two"]
      ]),
      [
        {
          to: 13,
          pieces: [
            ["one", ["first", "second", "third"]],
            [" two", ["second", "third"]],
            [" three", ["third"]]
          ]
        }
      ]
    )
  })

  it("give one piece when they hold the same text, and none for an empty one", () => {
    deepStrictEqual(
      told([
        ["first", 3, "one"],
        ["empty", 0, ""],
        ["second", 3, "one"]
      ]),
      [{ to: 3, pieces: [["one", ["first", "second"]]] }]
    )
  })

  it("are two stories when they disagree, also where both end at one offset", () => {
    deepStrictEqual(
      told([
        ["first", 9, "one"],
        ["second", 20, "two and more"],
        ["third", 9, "two"]
      ]),
      [
        { to: 9, pieces: [["one", ["first"]]] },
        {
          to: 20,
          pieces: [
            ["two", ["third", "second"]],
            [" and more", ["second"]]
          ]
        }
      ]
    )
    deepStrictEqual(
      told([
        ["first", 9, "one"],
        ["second", 9, "two"]
      ]),
      [
        { to: 9, pieces: [["one", ["first"]]] },
        { to: 9, pieces: [["two", ["second"]]] }
      ]
    )
  })

  it("keep a reading that reaches further with less text, because the next range goes on from it", () => {
    deepStrictEqual(
      told([
        ["long", 10, "one two"],
        ["short", 20, "one"]
      ]),
      [
        {
          to: 10,
          pieces: [
            ["one", ["short", "long"]],
            [" two", ["long"]]
          ]
        },
        { to: 20, pieces: [["one", ["short"]]] }
      ]
    )
  })

  it("keep both readings that end at one offset when one holds less, because the next range goes on from each", () => {
    deepStrictEqual(
      told([
        ["less", 9, "one"],
        ["more", 9, "one two"]
      ]),
      [
        { to: 9, pieces: [["one", ["less"]]] },
        {
          to: 9,
          pieces: [
            ["one", ["less", "more"]],
            [" two", ["more"]]
          ]
        }
      ]
    )
  })
})
