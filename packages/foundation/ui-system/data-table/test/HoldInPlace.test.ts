/**
 * An edited row held in place: put back where it was, said in the quiet line's words.
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { heldMove, heldMoveSentence, holdInPlace } from "@inventory/data-table/HoldInPlace.rules"

const keyOf = (item: string) => O.some(item)

describe("a row held in place", () => {
  it("puts the row back at its place, wherever the query moved it or whether it dropped it", () => {
    expect(holdInPlace({ items: ["a", "b", "c", "d"], held: { key: "d", index: 1, item: "d" }, keyOf })).toEqual([
      "a",
      "d",
      "b",
      "c"
    ])
    expect(holdInPlace({ items: ["a", "c"], held: { key: "b", index: 1, item: "b" }, keyOf })).toEqual(["a", "b", "c"])
    expect(holdInPlace({ items: ["a"], held: { key: "z", index: 5, item: "z" }, keyOf })).toEqual(["a", "z"])
  })

  it("says a row the table no longer holds is not there any more", () => {
    expect(
      O.map(
        heldMove({
          inTable: false,
          inQuery: false,
          groupThen: O.none(),
          groupNow: O.none(),
          indexThen: 0,
          indexNow: O.none()
        }),
        heldMoveSentence
      )
    ).toEqual(O.some("This item is not there any more: it may have been taken back with its import."))
  })

  it("says it leaves, moves into a group, moves in the order, or nothing", () => {
    const at = { inTable: true, groupThen: O.some("g:a"), indexThen: 3 }
    expect(
      O.map(heldMove({ ...at, inQuery: false, groupNow: O.none(), indexNow: O.none() }), heldMoveSentence)
    ).toEqual(O.some("No longer in this filter: it goes when you move on."))
    expect(
      O.map(
        heldMove({ ...at, inQuery: true, groupNow: O.some({ line: "g:b", words: "components" }), indexNow: O.some(9) }),
        heldMoveSentence
      )
    ).toEqual(O.some("Now in components: it moves when you move on."))
    expect(
      O.map(
        heldMove({ ...at, inQuery: true, groupNow: O.some({ line: "g:a", words: "packaging" }), indexNow: O.some(7) }),
        heldMoveSentence
      )
    ).toEqual(O.some("Its place in the order changes when you move on."))
    expect(
      heldMove({ ...at, inQuery: true, groupNow: O.some({ line: "g:a", words: "packaging" }), indexNow: O.some(3) })
    ).toEqual(O.none())
  })
})
