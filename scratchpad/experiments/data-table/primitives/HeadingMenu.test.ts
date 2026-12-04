import { describe, expect, it } from "@effect/vitest"

import { HeadingFacts, headingEntries } from "./HeadingMenu.rules.ts"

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
