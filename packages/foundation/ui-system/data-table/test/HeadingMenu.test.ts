import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { headingEntries, movesWithItsMenu, resizable } from "@inventory/data-table/HeadingMenu.rules"
import { HeadingFacts } from "@inventory/data-table/values/HeadingFacts.value"

const everything = { sortable: true, hideable: true, formats: true, groups: true }
const still = { moveLeft: false, moveRight: false, pinnable: false, unpinnable: false }

const facts = (fields: Omit<HeadingFacts.Encoded, keyof typeof still> & Partial<HeadingFacts.Encoded>) =>
  HeadingFacts.make({ ...still, ...fields })

describe("a heading's menu", () => {
  it("lists Sort, Hide, Format and Group by on a column today's heading sorts", () => {
    expect(headingEntries(facts({ plain: false, ...everything }))).toEqual(["Sort", "Hide", "Format", "GroupBy"])
    expect(headingEntries(facts({ plain: false, ...everything, formats: false, groups: false }))).toEqual([
      "Sort",
      "Hide"
    ])
  })

  it("lists Format and Group by alone on a plain heading whose column has both (Active, Lot tracked, Discontinued)", () => {
    expect(headingEntries(facts({ plain: true, ...everything }))).toEqual(["Format", "GroupBy"])
  })

  it("lists the one that applies on a plain heading whose column has one", () => {
    expect(headingEntries(facts({ plain: true, ...everything, groups: false }))).toEqual(["Format"])
    expect(headingEntries(facts({ plain: true, ...everything, formats: false }))).toEqual(["GroupBy"])
  })

  it("lists nothing on a plain heading whose column has neither (Tags, Dimensions, Vendors): its label alone", () => {
    expect(headingEntries(facts({ plain: true, ...everything, formats: false, groups: false }))).toEqual([])
  })
})

describe("moving and pinning from a heading's menu", () => {
  const moves = { moveLeft: true, moveRight: true, pinnable: true, unpinnable: false }

  it("lists Move left, Move right and Pin to start after today's entries and Format and Group by", () => {
    expect(headingEntries(facts({ plain: false, ...everything, ...moves }))).toEqual([
      "Sort",
      "Hide",
      "Format",
      "GroupBy",
      "MoveLeft",
      "MoveRight",
      "Pin"
    ])
    expect(headingEntries(facts({ plain: false, ...everything, ...moves, pinnable: false, unpinnable: true }))).toEqual(
      ["Sort", "Hide", "Format", "GroupBy", "MoveLeft", "MoveRight", "Unpin"]
    )
  })

  it("lists each only where its column can take it: no Move left on the first column, no Move right on the last", () => {
    expect(headingEntries(facts({ plain: false, ...everything, ...moves, moveLeft: false }))).not.toContain("MoveLeft")
    expect(headingEntries(facts({ plain: false, ...everything, ...moves, moveRight: false }))).not.toContain(
      "MoveRight"
    )
  })

  it("gives a plain heading with a menu the same entries after Format and Group by (Active, Lot tracked, Discontinued)", () => {
    expect(headingEntries(facts({ plain: true, ...everything, ...moves }))).toEqual([
      "Format",
      "GroupBy",
      "MoveLeft",
      "MoveRight",
      "Pin"
    ])
  })

  it("gives no menu to a heading that is its label alone, whatever its column can do (Tags, Dimensions, Vendors)", () => {
    expect(
      headingEntries(facts({ plain: true, ...everything, formats: false, groups: false, ...moves, unpinnable: true }))
    ).toEqual([])
    expect(movesWithItsMenu(facts({ plain: true, ...everything, formats: false, groups: false }))).toBe(false)
  })

  it("gives every column of the view a resize handle, and none to a column the screen draws beside the view", () => {
    const labelAlone = HeadingFacts.make({
      plain: true,
      sortable: false,
      hideable: false,
      formats: false,
      groups: false,
      moveLeft: false,
      moveRight: false,
      pinnable: false,
      unpinnable: false
    })
    expect([
      resizable({ ofTheView: true, facts: O.some(labelAlone) }),
      resizable({ ofTheView: false, facts: O.none() })
    ]).toEqual([true, false])
  })
})
