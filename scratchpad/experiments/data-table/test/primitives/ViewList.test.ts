import { describe, expect, it } from "@effect/vitest"

import { rankedBySearch } from "../../primitives/ViewList.rules.ts"

describe("the View list's order", () => {
  it("is ranked by the search while the box holds any text, a space included", () => {
    expect(rankedBySearch("SKU")).toBe(true)
    expect(rankedBySearch(" ")).toBe(true)
  })

  it("is the table's order again once the box is emptied", () => {
    expect(rankedBySearch("")).toBe(false)
  })
})
