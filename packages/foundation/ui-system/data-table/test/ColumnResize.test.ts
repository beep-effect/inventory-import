import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { resizeKey } from "@inventory/data-table/ColumnResize.rules"
import { heldLetGoSentence, movingSentence } from "@inventory/data-table/ColumnWords.rules"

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

describe("the View list's words for a move", () => {
  it("names the column by its label and its place among the listed columns", () => {
    expect(movingSentence({ label: "Unit cost", step: "moved", place: 2, of: 14 })).toBe(
      "Unit cost moved to position 2 of 14 columns."
    )
    expect(movingSentence({ label: "SKU", step: "stays", place: 3, of: 14, why: "None" })).toBe(
      "SKU stays at position 3 of 14 columns: it moves only among the columns not pinned."
    )
    expect(movingSentence({ label: "Tags", step: "lifted", place: 9, of: 14 })).toBe(
      "Tags picked up at position 9 of 14 columns. Up and Down move it, Space drops it, Escape puts it back."
    )
  })
})

describe("the note for held columns a frame cannot keep", () => {
  it("names them by label, one or several", () => {
    expect(heldLetGoSentence(["UoM"])).toBe(
      "UoM scrolls with the other columns here: held at the start, it would leave no room to see the rest."
    )
    expect(heldLetGoSentence(["Unit cost", "UoM", "Name"])).toBe(
      "Unit cost, UoM and Name scroll with the other columns here: held at the start, they would leave no room to see the rest."
    )
  })
})
