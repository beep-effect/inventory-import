import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { resizeKey } from "./ColumnResize.rules.ts"

describe("a resize handle's keys", () => {
  it("narrows and widens with the arrows, resets with Enter and leaves with F2 or Escape", () => {
    expect(A.map(["ArrowLeft", "ArrowRight", "Enter", "F2", "Escape"], (key) => resizeKey(key, "Handle"))).toEqual([
      O.some("Narrow"),
      O.some("Widen"),
      O.some("Reset"),
      O.some("Leave"),
      O.some("Leave")
    ])
  })

  it("leaves every other key alone, and enters the handle from its heading with F2 only", () => {
    expect(A.map(["Home", "End", "Tab", " ", "ArrowUp", "/"], (key) => resizeKey(key, "Handle"))).toEqual(
      A.replicate(O.none(), 6)
    )
    expect([resizeKey("F2", "Heading"), resizeKey("ArrowRight", "Heading"), resizeKey("Enter", "Heading")]).toEqual([
      O.some("Enter"),
      O.none(),
      O.none()
    ])
  })
})
