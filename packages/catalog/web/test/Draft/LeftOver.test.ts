/**
 * The rows a confirm did not include, as the result names them: the row as the person knows it, what they decided.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { decisionSentence, leftOverLines } from "@inventory/catalog-web/Draft/LeftOver.rules"
import { Named } from "@inventory/catalog-web/Draft/values/Named.value"

describe("the rows left over", () => {
  it("are named in the file's order, each with what the person had decided", () => {
    expect(
      leftOverLines(
        Named.make({
          rows: {
            "row-12": O.some(RowDecision.fromFlags({ out: true })),
            "row-3": O.some(RowDecision.fromFlags({ accepted: ["unitCost"], edits: { name: "Steel Tube 1in" } })),
            "row-55": O.none(),
            "row-7": O.some(RowDecision.fromFlags({ stored: "Replace", reverted: ["uom"] }))
          },
          beside: { "row-12": [O.some(RowDecision.fromFlags({ stored: "Keep" })), O.none()] },
          // What the import held of a row instead, where somebody decided it since.
          theirs: { "row-7": O.some(RowDecision.fromFlags({ kept: true })) }
        })
      )
    ).toEqual([
      { id: "row-3", row: "Row 3", decided: "accepted the proposal for Unit cost; typed Name: Steel Tube 1in" },
      {
        id: "row-7",
        row: "Row 7",
        decided:
          "replaced the stored item; undid the fix for Unit of measure (saved instead: kept over the other row with its SKU)"
      },
      { id: "row-12", row: "Row 12", decided: "left out" },
      { id: "row-12:0", row: "Row 12", decided: "kept the stored item, in another tab of yours" },
      { id: "row-12:1", row: "Row 12", decided: "took your decision back, in another tab of yours" },
      { id: "row-55", row: "Row 55", decided: "took your decision back" }
    ])
  })

  it("say typed values in the order of the item's fields, whatever order they were typed in", () => {
    // Typed Unit cost first, then Name: an unsent decision as the screen holds it, and the same one as it is stored.
    const typed = RowDecision.fromFlags({ edits: { unitCost: "4.58", name: "Steel Tube 1in" } })
    const stored = RowDecision.fromFlags({ edits: { name: "Steel Tube 1in", unitCost: "4.58" } })
    const said = "typed Name: Steel Tube 1in; typed Unit cost: 4.58"
    expect(decisionSentence(O.some(typed))).toBe(said)
    expect(decisionSentence(O.some(stored))).toBe(said)
    expect(leftOverLines(Named.make({ rows: { "row-3": O.some(typed) }, beside: {}, theirs: {} }))).toEqual([
      { id: "row-3", row: "Row 3", decided: said }
    ])
  })
})
