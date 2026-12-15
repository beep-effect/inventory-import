/**
 * A missing observation, an extra one and a changed operation all identify the first divergent step.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { firstDivergence } from "@beep/layer-tests/FirstDivergence"

const read = { operation: "read", observed: { count: 0 } }
const write = { operation: "write", observed: { count: 1 } }

it("compares independent values and operation names in order", () => {
  expect(firstDivergence({ expected: [read], actual: [{ operation: "read", observed: { count: 0 } }] })).toEqual(
    O.none()
  )
  const replay = { operation: "replay", observed: write.observed }
  expect(firstDivergence({ expected: [read, write, read], actual: [read, replay, write] })).toEqual(
    O.some({ position: 2, expected: O.some(write), actual: O.some(replay) })
  )
})

it("does not truncate either trace to the shorter run", () => {
  expect(firstDivergence({ expected: [read, write], actual: [read] })).toEqual(
    O.some({ position: 2, expected: O.some(write), actual: O.none() })
  )
  expect(firstDivergence({ expected: [read], actual: [read, write] })).toEqual(
    O.some({ position: 2, expected: O.none(), actual: O.some(write) })
  )
})
