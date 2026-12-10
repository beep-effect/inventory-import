/**
 * Whatever the query's lines and wherever the held row was: the held row is drawn exactly once, at its place (or last,
 * when the lines are now fewer), and every other line is the query's, in its order.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { holdInPlace } from "@inventory/data-table/HoldInPlace.rules"

const keys = S.Array(S.Int.check(S.isBetween({ minimum: 0, maximum: 30 })))
const place = S.Int.check(S.isBetween({ minimum: 0, maximum: 40 }))
const heldKey = S.Int.check(S.isBetween({ minimum: 0, maximum: 30 }))

describe("a row held in place, over any lines", () => {
  it.prop(
    "draws the held row once, at its place, and the others in the query's order",
    [keys, heldKey, place],
    ([lines, held, index]) => {
      const items = A.dedupe(A.map(lines, String))
      const key = String(held)
      const drawn = holdInPlace({ items, held: { key, index, item: key }, keyOf: O.some })
      const others = A.filter(items, (item) => item !== key)
      expect(A.filter(drawn, (item) => item === key).length).toBe(1)
      expect(A.filter(drawn, (item) => item !== key)).toEqual(others)
      expect(A.findFirstIndex(drawn, (item) => item === key)).toEqual(O.some(Math.min(index, others.length)))
    }
  )
})
